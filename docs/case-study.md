# Case Study: How Google Meet & WebRTC Work

> **Purpose:** This document explains the protocols, media pipelines, security guarantees, and scaling topologies behind modern browser-based video conferencing — using **Google Meet** as an industry reference — and shows how **Meeting Point** applies those same principles on a smaller, learning-friendly scale.

> **Epistemic Hygiene:** Google Meet's backend is proprietary. Throughout this document:
> - **[FACT]** marks statements backed by public IETF/W3C standards, Google documentation, or published engineering observations.
> - **[ASSUMPTION / INFERENCE]** marks reasonable architectural deductions about Google Meet's closed-source internals that are not formally specified in public docs.

---

## 1. WebRTC at a Glance

**WebRTC** (Web Real-Time Communication) is a suite of IETF protocols and W3C browser APIs that enables low-latency audio, video, and arbitrary data streaming directly between browsers (or between a browser and a media server) without plugins.

- **[FACT]** The IETF overview specification is **RFC 8825** (*Overview: Real-Time Protocols for Browser-Based Applications*), which defines how capture, framing, NAT traversal, security, and congestion control fit together.
- **[FACT]** Browsers expose three core JavaScript APIs:
  1. `MediaDevices.getUserMedia()` / `getDisplayMedia()` — capture camera, microphone, or screen.
  2. `RTCPeerConnection` — manage encoding, NAT traversal, encryption, and RTP media transport.
  3. `RTCDataChannel` — send arbitrary text or binary messages over SCTP (encrypted via DTLS).

---

## 2. Signaling (Deliberately Outside WebRTC)

- **[FACT]** WebRTC does **not** mandate a signaling protocol (RFC 8825 / JSEP RFC 8829, updated by RFC 9429). Applications are free to choose WebSockets, HTTP polling, gRPC, or XMPP to exchange session metadata before direct media flows.
- **[FACT]** Signaling carries four categories of messages:
  1. Room membership and presence (`join`, `leave`, peer lists).
  2. **Session Description Protocol (SDP)** offers and answers.
  3. **ICE candidates** discovered incrementally ("trickle ICE").
  4. Application-level control signals (mute requests, waiting room admit/deny, raise hand, recording notices).
- **[FACT]** Google Meet uses HTTPS/secure WebSocket-based channels for call setup and control signaling.
- **[ASSUMPTION / INFERENCE]** Internally, Google Meet likely separates stateless room/auth APIs from stateful signaling edge nodes backed by distributed pub/sub or RPC infrastructure inside Google's global network so a meeting can span multiple regions reliably.
- **In Meeting Point:** We use **Socket.IO over HTTP/WebSocket** with Zod-validated payloads and JWT authentication.

---

## 3. Session Description Protocol (SDP) & Offer/Answer

- **[FACT]** **SDP (RFC 8866)** is a text-based format describing multimedia session parameters — *not* media data itself. In WebRTC, SDP blobs describe:
  - Media tracks (`m=audio`, `m=video`, `m=application` for DataChannel).
  - Supported codecs, payload types, and header extensions (`a=rtpmap`, `a=fmtp`, `a=extmap`).
  - DTLS certificate fingerprints (`a=fingerprint`) and ICE roles/credentials (`a=ice-ufrag`, `a=ice-pwd`).
  - Track directions (`sendrecv`, `sendonly`, `recvonly`, `inactive`).
- **[FACT]** **JSEP (RFC 8829 / RFC 9429)** binds SDP to `RTCPeerConnection` through the Offer/Answer model: Peer A generates an `offer`, Peer B sets it as remote description and replies with an `answer`, and both converge on compatible codecs and transport parameters.
- **[FACT]** **Perfect Negotiation** (documented by MDN) solves *glare* — the race condition where both peers call `createOffer()` simultaneously. Each peer pair assigns one side `polite` and the other `impolite`; on collision, the polite peer rolls back its local offer (`setRemoteDescription({ type: "rollback" })`) and accepts the remote offer.
- **In Meeting Point:** `MeshMediaEngine` implements perfect negotiation symmetrically, using deterministic peer ID ordering to assign `polite` vs. `impolite`.

---

## 4. ICE, STUN & TURN (NAT Traversal)

Most devices sit behind home routers or corporate NATs/firewalls and do not have a directly reachable public IPv4 address.

| Protocol | Standard | Role | Cost / Bandwidth |
|---|---|---|---|
| **STUN** | **[FACT]** RFC 8489 | Discovers a client's public-facing IP and port ("server reflexive" candidate) by echoing a lightweight UDP/TCP binding request. | Very low (tiny discovery packets only). |
| **TURN** | **[FACT]** RFC 8656 | Acts as a media **relay** when symmetric NATs or strict firewalls block direct peer-to-peer packets. | High (relays all audio/video bytes). |
| **ICE** | **[FACT]** RFC 8445 | Orchestrates gathering *host* (local), *srflx* (STUN), and *relay* (TURN) candidates, runs connectivity checks, and selects the best working pair. | Built into every browser's WebRTC stack. |

- **[FACT]** Typical candidate priority order is: `host` (LAN) → `srflx` (direct P2P across NAT) → `relay` (TURN fallback).
- **[FACT]** Google Meet supports ICE over UDP and falls back to TCP/TLS (port 443) so calls work behind restrictive enterprise firewalls.
- **[ASSUMPTION / INFERENCE]** Google operates globally distributed anycast/edge media relays inside its own infrastructure so clients connect to the nearest Google Point of Presence rather than relying on third-party public TURN servers.
- **In Meeting Point:** ICE servers are configured via `.env` (`STUN_URLS`, `TURN_URLS`, `TURN_USERNAME`, `TURN_CREDENTIAL`). We document self-hosting **coturn** in `docs/coturn-setup.md` (Phase 4).

---

## 5. Audio & Video Codecs and Bandwidth Adaptation

### Audio
- **[FACT]** **RFC 7874** mandates **Opus** as the primary interactive audio codec for WebRTC (alongside G.711 PCMU/PCMA for legacy interoperability). Opus dynamically scales from narrowband speech (~6–12 kbps) to full-band stereo and supports **In-Band FEC** (Forward Error Correction) and **DTX** (Discontinuous Transmission) to preserve clarity under packet loss and silence.
- **[FACT]** Google Meet uses Opus for browser/mobile audio streams.

### Video
- **[FACT]** **RFC 7742** mandates mandatory-to-implement baseline support for **VP8** and **H.264** in WebRTC endpoints. Modern browsers additionally support **VP9** and **AV1**.
- **[FACT]** Google Meet leverages **VP9** (including **SVC — Scalable Video Coding**, allowing multiple spatial and temporal layers inside a single encoded stream) and has rolled out **AV1** for improved compression efficiency at low bitrates (reported by Chrome/Google developers as usable down to ~40 kbps in constrained conditions). **VP8** and **H.264** remain supported for compatibility and hardware acceleration/screen sharing scenarios.
- **[FACT]** Google Meet's official support docs list baseline bandwidth targets starting around ~1 Mbps symmetrical for standard video, scaling upward with multi-tile grids and HD resolutions.
- **[FACT]** WebRTC adapts dynamically to changing networks using congestion control (such as `transport-wide-cc` / GCC) to adjust bitrate, resolution, and frame rate before dropping the call.

### Meeting Point's Codec Approach
Meeting Point relies on the browser's native WebRTC codec negotiation (typically **Opus** for audio and **VP8/VP9/H.264** for video depending on browser hardware support). No server-side transcoding is performed.

---

## 6. Security & Encryption

- **[FACT]** Per **RFC 8826** and **RFC 8827**, unencrypted WebRTC media is **prohibited**. All compliant browsers enforce:
  - **DTLS (Datagram Transport Layer Security):** Runs over the ICE-selected transport to perform peer authentication (matching certificate fingerprints from SDP) and derive session keys.
  - **SRTP (Secure Real-time Transport Protocol):** Encrypts and authenticates every audio and video packet using keys negotiated via DTLS (**DTLS-SRTP**, RFC 5764).
  - **DTLS + SCTP:** Encrypts all `RTCDataChannel` messages (used by Meeting Point for file transfers).
- **[FACT]** Google Meet applies DTLS-SRTP cloud encryption by default between clients and Google's servers, and encrypts saved recordings at rest. Cipher suites such as `SRTP_AEAD_AES_256_GCM` and `AES_CM_128_HMAC_SHA1_80` are used in WebRTC/Meet implementations.
- **[FACT]** For high-compliance Google Workspace editions, Google Meet offers optional **Client-Side Encryption (CSE)** where keys are held by an external customer-managed key service so Google's media servers cannot decrypt the media payloads.
- **[ASSUMPTION / INFERENCE]** Without CSE enabled, an SFU (like Google Meet's default mode) decrypts SRTP at the server edge to inspect RTP headers, route layers, or generate server-side features (like live captions/cloud recording), then re-encrypts toward each receiver (*hop-by-hop* transport encryption rather than true end-to-end encryption).
- **In Meeting Point:** Because our initial topology is **peer-to-peer mesh**, media and `RTCDataChannel` file transfers are encrypted **directly browser-to-browser** with DTLS-SRTP / DTLS-SCTP. The signaling server never sees media packets or file chunks. Note: if Meeting Point later swaps in an SFU, encryption becomes hop-by-hop unless WebRTC Encoded Transform (`Insertable Streams` / E2EE) is added.

---

## 7. Multi-Party Topologies: Mesh vs. SFU vs. MCU

```mermaid
flowchart LR
  subgraph Mesh["Peer-to-Peer Mesh"]
    M1["A"] --- M2["B"]
    M1 --- M3["C"]
    M1 --- M4["D"]
    M2 --- M3
    M2 --- M4
    M3 --- M4
  end

  subgraph SFU["SFU (Selective Forwarding Unit)"]
    S1["A"] --> SServer["SFU Server"]
    S2["B"] --> SServer
    S3["C"] --> SServer
    S4["D"] --> SServer
    SServer --> S1
    SServer --> S2
    SServer --> S3
    SServer --> S4
  end

  subgraph MCU["MCU (Multipoint Control Unit)"]
    C1["A"] --> CServer["MCU Mixer"]
    C2["B"] --> CServer
    C3["C"] --> CServer
    C4["D"] --> CServer
    CServer --> C1
    CServer --> C2
    CServer --> C3
    CServer --> C4
  end
```

| Dimension | Mesh (P2P) | SFU (Google Meet) | MCU |
|---|---|---|---|
| **Connections per peer ($N$ users)** | $N - 1$ up & $N - 1$ down | 1 up (or simulcast/SVC), up to $N - 1$ down | 1 up, 1 down (composited stream) |
| **Client upload bandwidth** | Very high ($O(N)$) | Moderate (1 encoded stream + layers) | Low ($O(1)$) |
| **Server media CPU** | None (signaling only) | Low–moderate (packet forwarding, no transcode) | Very high (full decode + composite + re-encode) |
| **Media latency** | Lowest (direct path) | Low | Higher (mixing pipeline delay) |
| **Encryption boundary** | True E2E (browser ↔ browser) | Hop-by-hop by default (E2EE optional via CSE/SFrame) | Terminated at MCU server |
| **Practical room size** | **Up to ~4–6 participants** | Dozens to hundreds+ | Medium to large (legacy hardware friendly) |

- **[FACT]** Google Meet uses an **SFU-based** cloud architecture so participants only upload one stream (often layered with VP9 SVC / VP8 simulcast) while the server selectively forwards only the streams needed for the viewer's current layout and bandwidth.
- **[ASSUMPTION / INFERENCE]** Google Meet also uses server-side audio mixing or top-N active-speaker forwarding so clients in a 100-person meeting only decode a small subset of remote streams at once.
- **Why Meeting Point starts with Mesh:**
  1. Zero media server infrastructure to deploy or pay for while learning core WebRTC.
  2. Direct hands-on experience with SDP, ICE, perfect negotiation, `replaceTrack`, and `RTCDataChannel`.
  3. Clean `MediaEngine` abstraction (`client/src/media/MediaEngine.ts`) lets us swap in an SFU (such as **mediasoup**) later without rewriting the React UI.

---

## 8. Summary of Public Facts vs. Assumptions

| Topic | Public Fact | Assumption / Inference (Proprietary Internals) |
|---|---|---|
| Signaling | HTTPS/WebSockets; protocol not fixed by WebRTC | Exact internal Google RPC/pub-sub topology and node sharding |
| Media Routing | Cloud SFU; supports VP9 SVC, AV1, VP8, H.264, Opus | Exact thresholds for top-N speaker forwarding and server-side layout heuristics |
| Firewall Traversal | ICE with UDP & TCP/TLS port 443 fallback | Internal Google relay placement, routing policies, and load balancing |
| Encryption | Mandatory DTLS-SRTP; optional Workspace CSE | Exact internal key rotation cadence and server-side pipeline boundaries |

---

## 9. Sources & Further Reading

1. **IETF RFC 8825** — *Overview: Real-Time Protocols for Browser-Based Applications*: https://www.rfc-editor.org/info/rfc8825
2. **IETF RFC 8826** — *Security Considerations for WebRTC*: https://www.rfc-editor.org/info/rfc8826
3. **IETF RFC 8827** — *WebRTC Security Architecture*: https://www.rfc-editor.org/info/rfc8827
4. **IETF RFC 8829 / RFC 9429** — *JavaScript Session Establishment Protocol (JSEP)*: https://www.rfc-editor.org/info/rfc8829
5. **IETF RFC 8866** — *SDP: Session Description Protocol*: https://www.rfc-editor.org/info/rfc8866
6. **IETF RFC 8445** — *Interactive Connectivity Establishment (ICE)*: https://www.rfc-editor.org/info/rfc8445
7. **IETF RFC 8489** — *STUN (Session Traversal Utilities for NAT)*: https://www.rfc-editor.org/info/rfc8489
8. **IETF RFC 8656** — *TURN (Traversal Using Relays around NAT)*: https://www.rfc-editor.org/info/rfc8656
9. **IETF RFC 7874** — *WebRTC Audio Codec and Processing Requirements (Opus)*: https://www.rfc-editor.org/info/rfc7874
10. **IETF RFC 7742** — *WebRTC Video Processing and Codec Requirements*: https://www.rfc-editor.org/info/rfc7742
11. **MDN Web Docs** — *The WebRTC Perfect Negotiation Pattern*: https://developer.mozilla.org/en-US/docs/Web/API/WebRTC_API/Perfect_negotiation
12. **Google Workspace Help** — *Learn about Meet security and privacy* & *Client-side encryption*: https://support.google.com/meet/answer/9852160
13. **Google Meet Bandwidth & AV1 Engineering Notes** — *Prepare your network for Meet* (Google Support) and Chrome / WebRTC AV1 low-bandwidth announcements (via [webrtchacks.com](https://webrtchacks.com/) and [developer.chrome.com](https://developer.chrome.com/)).
