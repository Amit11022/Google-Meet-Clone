# Meeting Point — System Architecture

> **Goal:** Provide a clear visual map of Meeting Point's components, data flows, security boundaries, and the modular **SFU-ready** media layer so the codebase stays easy to learn and extend.

---

## 1. High-Level System Architecture

Meeting Point separates the **control/signaling plane** (Express + Socket.IO + MongoDB) from the **media/data plane** (browser-to-browser WebRTC today, swappable to an SFU later).

```mermaid
flowchart TB
  subgraph Clients["Browser Clients (2-6 Participants)"]
    BrowserA["Browser A (React + Vite + WebRTC)"]
    BrowserB["Browser B (React + Vite + WebRTC)"]
  end

  subgraph Backend["Node.js Backend (TypeScript)"]
    API["Express REST API (Auth, Meetings, ICE Config)"]
    WS["Socket.IO Server (Rooms, Signaling, Host Guards)"]
    Val["Zod Validation & JWT Auth Middleware"]
    RoomState["In-Memory Room State (Presence, Waiting Room, Recording Flag)"]
  end

  subgraph Data["Persistence & NAT Traversal"]
    DB["MongoDB (Users & Meeting Metadata)"]
    STUN["STUN Server (Address Discovery)"]
    TURN["TURN Server / coturn (Optional Relay)"]
  end

  BrowserA -- "HTTPS REST + JWT" --> API
  BrowserB -- "HTTPS REST + JWT" --> API
  BrowserA -- "WebSocket (Socket.IO)" --> WS
  BrowserB -- "WebSocket (Socket.IO)" --> WS

  API --> Val --> DB
  WS --> Val --> RoomState
  RoomState -. "Read/Update Metadata" .-> DB

  BrowserA -- "ICE Discovery" --> STUN
  BrowserB -- "ICE Discovery" --> STUN
  BrowserA -. "Relay Fallback" .-> TURN
  BrowserB -. "Relay Fallback" .-> TURN

  BrowserA <== "DTLS-SRTP Audio/Video + DTLS-SCTP Files" ==> BrowserB
```

### Key Architectural Responsibilities
- **Client (`client/`):** UI, theme management, device capture, active speaker detection, canvas+Web Audio recording, and peer connection lifecycle via `MediaEngine`.
- **Server (`server/`):** Never touches raw media bytes. Validates every REST request and Socket.IO event with **Zod**, signs/verifies **JWTs**, enforces **host-only permissions**, manages waiting rooms, relays signaling messages, and serves ICE credentials from `.env`.
- **Shared (`shared/`):** Single source of truth for TypeScript interfaces, Socket.IO event names, and payload DTOs shared across client and server.

---

## 2. Repository Module Map

```mermaid
flowchart LR
  subgraph SharedPkg["shared/"]
    Types["Socket Events, Room DTOs, Error Codes"]
  end

  subgraph ClientPkg["client/src/"]
    Pages["Pages (Landing, Dashboard, Lobby, Room)"]
    Hooks["Hooks (Devices, Speaker, Shortcuts)"]
    Ctx["Contexts (Auth, Theme, Meeting)"]
    Media["media/ (MediaEngine, Mesh, Screen, Files, Recorder)"]
    SocketC["socket/ (Typed Socket.IO Client)"]
  end

  subgraph ServerPkg["server/src/"]
    Config["config/ (Env, MongoDB, ICE)"]
    Models["models/ (User, Meeting)"]
    Routes["routes/ (Auth, Meetings, ICE)"]
    SocketS["socket/ (Handlers, Room Manager, Guards)"]
  end

  Pages --> Hooks --> Ctx
  Ctx --> Media
  Ctx --> SocketC
  Media --> SocketC
  SocketC <--> SocketS
  Routes --> Models --> Config
  SocketS --> Models
  SharedPkg -.-> ClientPkg
  SharedPkg -.-> ServerPkg
```

---

## 3. Modular Media Layer (Swapping Mesh → SFU Later)

The React UI never instantiates `RTCPeerConnection` directly. It depends only on the `MediaEngine` interface so **mediasoup** (or another SFU) can be dropped in later with zero changes to meeting UI components.

```mermaid
classDiagram
  class MediaEngine {
    <<interface>>
    +join(roomId, peerId, iceServers, existingPeers) Promise~void~
    +leave() void
    +setLocalStream(stream) void
    +replaceVideoTrack(track) Promise~void~
    +setAudioEnabled(enabled) void
    +setVideoEnabled(enabled) void
    +sendFile(file, targetPeerId?) Promise~void~
    +on(event, handler) void
  }

  class MeshMediaEngine {
    -peers Map~string, PeerSlot~
    -politePeerRule(selfId, remoteId) boolean
    -handleOfferCollision() Promise~void~
    +join(...)
    +replaceVideoTrack(...)
    +sendFile(...)
  }

  class MediasoupMediaEngine {
    <<future>>
    -device MediasoupDevice
    -sendTransport Transport
    -recvTransport Transport
    +join(...)
    +replaceVideoTrack(...)
    +sendFile(...)
  }

  MediaEngine <|.. MeshMediaEngine : Phase 4+
  MediaEngine <|.. MediasoupMediaEngine : Future SFU upgrade
```

**Why this boundary matters:**
- Today (`MeshMediaEngine`), each peer creates $N - 1$ `RTCPeerConnection` objects and exchanges files over direct `RTCDataChannel`s.
- Tomorrow (`MediasoupMediaEngine`), each peer opens only one send transport and one receive transport to an SFU worker, while `MeetingRoom`, `TileGrid`, `ScreenShare`, `Chat`, and `Recording` continue calling the exact same interface methods.

---

## 4. Auth, Waiting Room & Server-Enforced Permissions

```mermaid
sequenceDiagram
  actor User as User / Guest
  participant Client as Meeting Point Client
  participant API as Express REST API
  participant DB as MongoDB
  participant WS as Socket.IO Server
  actor Host as Meeting Host

  alt Email Account
    User->>Client: Enter email + password
    Client->>API: POST /api/auth/login
    API->>DB: Verify bcrypt hash
    API-->>Client: Signed JWT (userId, name, role=user)
  else Guest Join
    User->>Client: Enter display name
    Client->>API: POST /api/auth/guest
    API-->>Client: Short-lived guest JWT (guestId, name, role=guest)
  end

  Client->>WS: Connect with auth.token (JWT)
  WS-->>Client: Verified socket identity
  Client->>WS: Emit room:join (meetingCode)

  alt Waiting Room Enabled & Not Host
    WS-->>Client: room:waiting
    WS-->>Host: waiting:updated (pending user)
    Host->>WS: Emit host:admit (targetId)
    WS->>WS: Verify caller === room.hostId
    WS-->>Client: room:joined (peers, ICE, isHost=false)
  else Host or Waiting Room Disabled
    WS-->>Client: room:joined (peers, ICE, isHost)
  end
```

---

## 5. Media, Screen Share, File Transfer & Recording Flows

### Screen Sharing (`replaceTrack`)
Instead of tearing down and renegotiating every connection, `replaceVideoTrack(screenTrack)` swaps the outgoing video track on each active `RTCRtpSender`. When the user stops sharing (from the UI or the browser's native stop bar), `track.onended` automatically restores the camera track.

### File Sharing (`RTCDataChannel` with Backpressure)
```mermaid
flowchart LR
  File["Selected File (<= 25 MiB)"] --> Check["Size & Type Check"]
  Check --> Slice["Slice into 16 KB Chunks"]
  Slice --> Buffer{"bufferedAmount > threshold?"}
  Buffer -- "Yes" --> Wait["Wait for bufferedamountlow"] --> Buffer
  Buffer -- "No" --> DC["RTCDataChannel.send()"]
  DC --> Reassemble["Receiver Reassembles Blob"]
  Reassemble --> Warn["Safety Warning Modal (unknown/risky types)"]
  Warn --> Download["Safe Download via Object URL"]
```

### Local Host Recording (Canvas + Web Audio API)
```mermaid
flowchart LR
  RemoteV["Remote Video Elements"] --> Canvas["Offscreen Composition Canvas"]
  LocalV["Local Video / Screen Share"] --> Canvas
  Canvas --> CStream["canvas.captureStream(30 fps)"]

  RemoteA["Remote Audio Tracks"] --> Mix["AudioContext + MediaStreamDestination"]
  LocalA["Local Mic Track"] --> Mix

  CStream --> Combined["Combined MediaStream"]
  Mix --> Combined
  Combined --> MR["MediaRecorder (WebM VP9/VP8 + Opus)"]
  MR --> Blob["Download .webm File"]

  HostUI["Host Clicks Record"] --> Server["Socket.IO (Verify Host)"] --> Banner["Broadcast Recording Notice to All Peers"]
```

---

## 6. Security & Trust Boundaries

1. **No hardcoded secrets:** `JWT_SECRET`, `MONGODB_URI`, and TURN credentials live exclusively in `.env` (documented in `.env.example`).
2. **Input validation everywhere:** Zod validates both REST JSON bodies and every Socket.IO event payload before touching room state or MongoDB.
3. **Server-side authority:** Host actions (`host:admit`, `host:deny`, `host:mute-request`, `host:remove`, `recording:start`, `recording:stop`) verify `socket.data.userId === room.hostId` on the server; client flags are never trusted.
4. **XSS-safe rendering:** Chat messages and participant names render as plain React text nodes (never `dangerouslySetInnerHTML`).
5. **HTTPS requirement in production:** Browsers restrict `getUserMedia()` and `getDisplayMedia()` to **secure contexts** (`https://` or `http://localhost`).
6. **File transfer safety:** Files are never auto-executed or previewed blindly; risky or unknown MIME types trigger an explicit confirmation dialog before download.

---

## 7. Known Design Trade-Offs

- **Mesh ceiling (4–6 users):** Upload bandwidth and CPU scale linearly with peer count ($N - 1$ encodings/connections per client).
- **Client-side recording limits:** Host CPU/memory constrains recording length and resolution; if the host closes the tab, recording stops.
- **In-memory room state:** Fast and simple for single-instance deployment, though horizontal scaling across multiple Node.js processes would require a Redis adapter for Socket.IO and shared room state.
