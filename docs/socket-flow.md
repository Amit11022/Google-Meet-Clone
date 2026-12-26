# Socket.IO Event Flow & Payload Reference

> **Purpose:** Complete sequence diagrams and payload reference for every real-time event handled by the **Meeting Point** Socket.IO server (`server/src/socket/handlers.ts`). TypeScript contracts live in `shared/src/index.ts`, and every incoming payload is validated with **Zod** (`server/src/validation/schemas.ts`).

---

## 1. Connection, Room Join, Waiting Room & Reconnection

```mermaid
sequenceDiagram
  autonumber
  participant Host as Host Client
  participant Guest as Guest Client
  participant Server as Socket.IO Server
  participant DB as MongoDB

  Note over Host,Server: Handshake authenticates JWT via socket.handshake.auth.token
  Host->>Server: connect(auth.token)
  Server-->>Host: connected (socket.data.user set)

  Host->>Server: room:join { roomCode, isMicOn, isCameraOn }
  Server->>DB: Find or create Meeting metadata
  Server-->>Host: room:joined (RoomJoinedPayload + ack ok)

  Guest->>Server: connect(auth.token = guest JWT)
  Guest->>Server: room:join { roomCode, isMicOn, isCameraOn }

  alt Waiting room enabled and caller is non-host guest
    Server-->>Guest: room:waiting { roomCode, message }
    Server-->>Host: waiting:updated { waiting[] }
    alt Host admits
      Host->>Server: host:admit { roomCode, targetPeerId }
      Server->>Server: Verify caller === room.hostId
      Server-->>Guest: room:joined (RoomJoinedPayload)
      Server-->>Host: peer:joined { participant }
      Server-->>Host: waiting:updated { waiting[] }
    else Host denies
      Host->>Server: host:deny { roomCode, targetPeerId }
      Server-->>Guest: room:denied { roomCode, reason }
      Server-->>Host: waiting:updated { waiting[] }
    end
  else Waiting room off or signed-in member
    Server-->>Guest: room:joined (RoomJoinedPayload)
    Server-->>Host: peer:joined { participant }
  end

  Note over Guest,Server: Temporary disconnect (15s grace window)
  Guest--xServer: transport disconnect
  Server-->>Host: peer:disconnected { peerId, temporary: true }

  alt Reconnects within 15s
    Guest->>Server: room:join { roomCode, isMicOn, isCameraOn }
    Server-->>Guest: room:joined (reconnected: true)
    Server-->>Host: peer:reconnected { participant }
  else Grace window expires
    Server-->>Host: peer:left { peerId, name }
  end

  Guest->>Server: room:leave { roomCode }
  Server-->>Host: peer:left { peerId, name }
```

---

## 2. WebRTC Signaling, Chat, Media State & Host Controls

```mermaid
sequenceDiagram
  autonumber
  participant A as Peer A (Host)
  participant Server as Socket.IO Server
  participant B as Peer B

  Note over A,B: Phase 4+ WebRTC signaling relay (opaque to server)
  A->>Server: signal:description { roomCode, targetPeerId, description }
  Server-->>B: signal:description { fromPeerId, description }
  A->>Server: signal:ice-candidate { roomCode, targetPeerId, candidate }
  Server-->>B: signal:ice-candidate { fromPeerId, candidate }

  Note over A,B: Live mic / camera / screen share / hand state
  A->>Server: peer:media-state { roomCode, isMicOn?, isCameraOn?, isSharingScreen?, isHandRaised? }
  Server-->>A: peer:media-state { peerId, isMicOn, isCameraOn, isSharingScreen, isHandRaised }
  Server-->>B: peer:media-state { peerId, isMicOn, isCameraOn, isSharingScreen, isHandRaised }

  Note over A,B: Chat & Reactions (rate-limited)
  A->>Server: chat:send { roomCode, text }
  Server-->>A: chat:message (ChatMessageDTO + ack)
  Server-->>B: chat:message (ChatMessageDTO)
  B->>Server: reaction:send { roomCode, emoji }
  Server-->>A: reaction:received { id, senderId, senderName, emoji, sentAt }
  Server-->>B: reaction:received { id, senderId, senderName, emoji, sentAt }

  Note over A,B: Server-enforced Host Controls
  A->>Server: host:mute-request { roomCode, targetPeerId }
  Server-->>B: host:mute-requested { roomCode, hostName }
  A->>Server: host:remove { roomCode, targetPeerId }
  Server-->>B: room:removed { roomCode, reason }
  Server-->>A: peer:left { peerId, name }
  A->>Server: host:set-waiting-room { roomCode, enabled }
  Server-->>A: room:waiting-room-updated { roomCode, enabled }
  Server-->>B: room:waiting-room-updated { roomCode, enabled }

  Note over A,B: Recording Notice (host-only)
  A->>Server: recording:start { roomCode }
  Server-->>A: recording:updated { isRecording: true, startedBy, startedByName, startedAt }
  Server-->>B: recording:updated { isRecording: true, startedBy, startedByName, startedAt }
  A->>Server: recording:stop { roomCode }
  Server-->>A: recording:updated { isRecording: false }
  Server-->>B: recording:updated { isRecording: false }
```

---

## 3. Complete Event & Payload Table

### Client → Server Events

| Event | Payload | Auth / Guard | Ack |
|---|---|---|---|
| `room:join` | `{ roomCode, isMicOn?, isCameraOn? }` | JWT required; enforces `maxParticipants` & removed list | `{ ok, data: { status: 'joined' \| 'waiting', room? } }` |
| `room:leave` | `{ roomCode }` | JWT required | — |
| `peer:media-state` | `{ roomCode, isMicOn?, isCameraOn?, isSharingScreen?, isHandRaised? }` | Must be active room member | — |
| `signal:description` | `{ roomCode, targetPeerId, description: { type, sdp? } }` | Active room member only | — |
| `signal:ice-candidate` | `{ roomCode, targetPeerId, candidate: { candidate, sdpMid?, sdpMLineIndex?, usernameFragment? } }` | Active room member only | — |
| `chat:send` | `{ roomCode, text }` (1–1000 chars) | Active room member; min 250 ms interval | `{ ok, data: ChatMessageDTO }` |
| `reaction:send` | `{ roomCode, emoji }` (1–8 chars) | Active room member; min 400 ms interval | — |
| `host:admit` | `{ roomCode, targetPeerId }` | **Host only** (`room.hostId === user.id`) | `SocketAck` |
| `host:deny` | `{ roomCode, targetPeerId }` | **Host only** | `SocketAck` |
| `host:mute-request` | `{ roomCode, targetPeerId }` | **Host only** | `SocketAck` |
| `host:remove` | `{ roomCode, targetPeerId }` | **Host only** (cannot self-remove) | `SocketAck` |
| `host:set-waiting-room` | `{ roomCode, enabled }` | **Host only**; persists to MongoDB | `SocketAck` |
| `recording:start` | `{ roomCode }` | **Host only** | `SocketAck` |
| `recording:stop` | `{ roomCode }` | **Host only** | `SocketAck` |

### Server → Client Events

| Event | Payload | Recipients |
|---|---|---|
| `room:joined` | `RoomJoinedPayload` (`roomCode`, `hostId`, `self`, `participants[]`, `waiting[]`, `chatHistory[]`, `recording`, `waitingRoomEnabled`, `startedAt`, `reconnected`) | Joining/admitted/reconnecting socket |
| `room:waiting` | `{ roomCode, message }` | Waiting guest socket |
| `room:denied` | `{ roomCode, reason }` | Denied guest socket |
| `room:removed` | `{ roomCode, reason }` | Removed participant socket |
| `room:error` | `{ code, message }` | Offending caller socket |
| `room:waiting-room-updated` | `{ roomCode, enabled }` | Entire room |
| `peer:joined` | `{ participant: ParticipantState }` | Existing room members |
| `peer:reconnected` | `{ participant: ParticipantState }` | Existing room members |
| `peer:disconnected` | `{ peerId, temporary: true }` | Existing room members |
| `peer:left` | `{ peerId, name }` | Remaining room members |
| `peer:media-state` | `{ peerId, isMicOn, isCameraOn, isSharingScreen, isHandRaised }` | Entire room |
| `waiting:updated` | `{ waiting: WaitingParticipant[] }` | Host socket only |
| `signal:description` | `{ fromPeerId, description }` | Target peer socket only |
| `signal:ice-candidate` | `{ fromPeerId, candidate }` | Target peer socket only |
| `chat:message` | `ChatMessageDTO` (`id`, `roomCode`, `senderId`, `senderName`, `text`, `sentAt`) | Entire room |
| `reaction:received` | `{ id, senderId, senderName, emoji, sentAt }` | Entire room |
| `host:mute-requested` | `{ roomCode, hostName }` | Target participant socket |
| `recording:updated` | `{ isRecording, startedBy?, startedByName?, startedAt? }` | Entire room |

---

## 4. Error Codes

| Code | Meaning |
|---|---|
| `AUTH_REQUIRED` / `INVALID_TOKEN` | Missing or invalid/expired JWT during Socket.IO handshake |
| `VALIDATION_ERROR` | Payload failed Zod schema validation |
| `ROOM_NOT_FOUND` | Action targeted a room with no active state |
| `ROOM_FULL` | Room reached `MAX_PARTICIPANTS_PER_ROOM` (default `6`) |
| `FORBIDDEN` | Non-host attempted a host-only action |
| `NOT_IN_ROOM` / `NOT_WAITING` | Target or sender not in expected room state |
| `REMOVED` | Peer was previously removed by host in this session |
| `RATE_LIMITED` | Chat or reaction emitted faster than allowed interval |
