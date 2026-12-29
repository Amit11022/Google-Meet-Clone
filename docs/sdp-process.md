# SDP Handshake, Trickle ICE & Perfect Negotiation

> **Purpose:** Visual walkthrough of how **Meeting Point** establishes peer-to-peer WebRTC audio/video connections using `MeshMediaEngine` (`client/src/media/MeshMediaEngine.ts`).

---

## 1. End-to-End Handshake (Offer / Answer + Trickle ICE)

When two peers are in the same Socket.IO room, they exchange **SDP** descriptions and **ICE candidates** through the signaling server. Once a working network path is verified, **all audio and video packets flow directly peer-to-peer (encrypted with DTLS-SRTP)**.

```mermaid
sequenceDiagram
  autonumber
  participant A as Peer A (polite = true)
  participant Sig as Socket.IO Signaling Server
  participant B as Peer B (polite = false)
  participant STUN as STUN / TURN Server

  Note over A,B: Both create RTCPeerConnection and attach local tracks
  A->>A: onnegotiationneeded → setLocalDescription() [offer]
  A->>Sig: signal:description { type: "offer", sdp }
  Sig-->>B: signal:description { fromPeerId: A, offer }

  B->>B: setRemoteDescription(offer)
  B->>B: setLocalDescription() [answer]
  B->>Sig: signal:description { type: "answer", sdp }
  Sig-->>A: signal:description { fromPeerId: B, answer }
  A->>A: setRemoteDescription(answer)

  par Trickle ICE gathering (runs concurrently)
    A->>STUN: Gather srflx / relay candidates
    A->>Sig: signal:ice-candidate { candidate }
    Sig-->>B: signal:ice-candidate { fromPeerId: A, candidate }
    B->>B: addIceCandidate(candidate)
  and
    B->>STUN: Gather srflx / relay candidates
    B->>Sig: signal:ice-candidate { candidate }
    Sig-->>A: signal:ice-candidate { fromPeerId: B, candidate }
    A->>A: addIceCandidate(candidate)
  end

  A<==>B: DTLS handshake → SRTP encrypted media (ontrack fires)
```

---

## 2. What SDP Negotiates (Without Carrying Media)

| SDP Section / Attribute | Purpose |
|---|---|
| `m=audio` / `m=video` | Declares media lines and direction (`sendrecv`, `recvonly`, etc.). |
| `a=rtpmap` / `a=fmtp` | Negotiates compatible codecs (Opus, VP8/VP9/H.264) and features (FEC, DTX). |
| `a=ice-ufrag` / `a=ice-pwd` | Ephemeral credentials authenticating ICE connectivity checks. |
| `a=fingerprint` | SHA-256 hash of the peer's DTLS certificate to prevent MITM attacks. |
| `a=ssrc` / `a=mid` | Identifies individual tracks multiplexed onto one transport (`BUNDLE`). |

---

## 3. Perfect Negotiation (Solving "Glare")

If **both** peers add tracks and emit an `offer` at the exact same instant, their signaling state collides (*glare*). **Meeting Point** resolves this symmetrically using a deterministic rule:

```ts
const polite = selfPeerId.localeCompare(remotePeerId) < 0;
```

```mermaid
flowchart TD
  Incoming["Incoming SDP Offer"] --> Check{"makingOffer or signalingState != stable?"}
  Check -- "No" --> Accept["setRemoteDescription(offer) → create & send answer"]
  Check -- "Yes (Glare!)" --> Role{"Am I polite?"}
  Role -- "No (impolite)" --> Ignore["Ignore colliding offer (keep mine)"]
  Role -- "Yes (polite)" --> Rollback["setRemoteDescription(offer) (implicit rollback) → send answer"]
```

Why this is great for learning and production:
1. Neither peer needs to be hardcoded as "caller" vs. "callee".
2. Renegotiations (e.g., adding a mic after initially joining listen-only) follow the exact same path.
3. No stuck `have-local-offer` deadlocks when both tabs join or reconnect simultaneously.

---

## 4. Connection Lifecycle & Dropped Connections

```mermaid
stateDiagram-v2
  [*] --> connecting
  connecting --> connected : ICE pair selected & DTLS complete
  connected --> reconnecting : temporary disconnect (2.5s grace)
  reconnecting --> connected : path recovers automatically
  reconnecting --> reconnecting : restartIce() sends new offer
  reconnecting --> failed : ICE restart exhausted
  failed --> [*]
```

When a peer's `connectionState` or `iceConnectionState` hits `disconnected` for more than **2.5 seconds** (or `failed` immediately), `MeshMediaEngine` triggers **`pc.restartIce()`**, which fires `onnegotiationneeded` with fresh ICE credentials while preserving existing tracks.
