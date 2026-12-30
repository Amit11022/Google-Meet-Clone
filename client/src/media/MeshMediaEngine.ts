import type { IceServerConfig } from '@meeting-point/shared';
import type { MeetingSocket } from '../socket/socket';
import type { MediaEngine, MediaEngineEvents, PeerConnectionStatus } from './MediaEngine';

interface PeerSlot {
  peerId: string;
  pc: RTCPeerConnection;
  remoteStream: MediaStream;
  /** Polite peer yields & rolls back on offer collision (glare). */
  polite: boolean;
  /** True while creating/setting a local offer. */
  makingOffer: boolean;
  /** True when impolite peer ignores an incoming colliding offer. */
  ignoreOffer: boolean;
  /** Guards against race conditions between setRemoteDescription and ICE candidates. */
  isSettingRemoteAnswerPending: boolean;
  /** Senders tracked so tracks can be replaced (screen share) without leaks. */
  audioSender: RTCRtpSender | null;
  videoSender: RTCRtpSender | null;
  iceRestartedOnce: boolean;
  iceRestartTimer: number | null;
}

/**
 * Peer-to-peer WebRTC Mesh implementation of `MediaEngine`.
 *
 * Uses the W3C/MDN **Perfect Negotiation** pattern so both sides execute the
 * exact same symmetric signaling code regardless of who joined first:
 *   - Compare `selfPeerId` vs `remotePeerId` deterministically to pick one `polite`
 *     and one `impolite` peer.
 *   - On glare (both send offers at the same time), the polite peer rolls back its
 *     local offer and accepts the remote offer; the impolite peer ignores it.
 *
 * Practical ceiling: ~4–6 participants (each peer encodes/uploads N−1 streams).
 */
export class MeshMediaEngine implements MediaEngine {
  private readonly socket: MeetingSocket;
  private readonly peers = new Map<string, PeerSlot>();
  private readonly listeners: {
    [K in keyof MediaEngineEvents]: Set<MediaEngineEvents[K]>;
  } = {
    remoteStream: new Set(),
    remoteStreamRemoved: new Set(),
    connectionState: new Set(),
  };

  private roomCode = '';
  private selfPeerId = '';
  private iceServers: IceServerConfig[] = [];
  private localStream: MediaStream | null = null;
  private joined = false;

  // Bound socket listener references so `leave()` cleanly detaches them
  private readonly handleDescription = (payload: {
    fromPeerId: string;
    description: {
      type: 'offer' | 'answer' | 'pranswer' | 'rollback';
      sdp?: string;
    };
  }) => {
    void this.onRemoteDescription(payload.fromPeerId, payload.description);
  };

  private readonly handleIceCandidate = (payload: {
    fromPeerId: string;
    candidate: RTCIceCandidateInit;
  }) => {
    void this.onRemoteIceCandidate(payload.fromPeerId, payload.candidate);
  };

  constructor(socket: MeetingSocket) {
    this.socket = socket;
  }

  on<K extends keyof MediaEngineEvents>(event: K, listener: MediaEngineEvents[K]): () => void {
    this.listeners[event].add(listener);
    return () => {
      this.listeners[event].delete(listener);
    };
  }

  private emit<K extends keyof MediaEngineEvents>(
    event: K,
    ...args: Parameters<MediaEngineEvents[K]>
  ): void {
    for (const listener of this.listeners[event]) {
      (listener as (...a: Parameters<MediaEngineEvents[K]>) => void)(...args);
    }
  }

  join(params: {
    roomCode: string;
    selfPeerId: string;
    iceServers: IceServerConfig[];
    existingPeerIds: string[];
  }): void {
    if (this.joined) {
      // Refresh ICE servers / peer list if re-joining after reconnection
      this.roomCode = params.roomCode;
      this.iceServers = params.iceServers;
      for (const peerId of params.existingPeerIds) {
        if (peerId !== this.selfPeerId) this.addPeer(peerId);
      }
      return;
    }

    this.roomCode = params.roomCode;
    this.selfPeerId = params.selfPeerId;
    this.iceServers = params.iceServers;
    this.joined = true;

    this.socket.on('signal:description', this.handleDescription);
    this.socket.on('signal:ice-candidate', this.handleIceCandidate);

    for (const peerId of params.existingPeerIds) {
      if (peerId !== this.selfPeerId) {
        this.addPeer(peerId);
      }
    }
  }

  addPeer(peerId: string): void {
    if (!this.joined || peerId === this.selfPeerId) return;
    if (this.peers.has(peerId)) return;
    this.createPeerSlot(peerId);
  }

  removePeer(peerId: string): void {
    const slot = this.peers.get(peerId);
    if (!slot) return;
    if (slot.iceRestartTimer !== null) {
      window.clearTimeout(slot.iceRestartTimer);
    }
    slot.pc.onnegotiationneeded = null;
    slot.pc.onicecandidate = null;
    slot.pc.ontrack = null;
    slot.pc.onconnectionstatechange = null;
    slot.pc.oniceconnectionstatechange = null;
    slot.pc.close();
    this.peers.delete(peerId);
    this.emit('remoteStreamRemoved', peerId);
  }

  setLocalStream(stream: MediaStream | null): void {
    this.localStream = stream;
    const audioTrack = stream?.getAudioTracks()[0] ?? null;
    const videoTrack = stream?.getVideoTracks()[0] ?? null;

    for (const slot of this.peers.values()) {
      void this.syncTracksToPeer(slot, audioTrack, videoTrack);
    }
  }

  async replaceVideoTrack(track: MediaStreamTrack | null): Promise<void> {
    const updates = Array.from(this.peers.values()).map(async (slot) => {
      if (slot.videoSender) {
        await slot.videoSender.replaceTrack(track);
      } else if (track) {
        // Fallback stream covers listen-only users sharing their screen without a camera
        const hostStream = this.localStream ?? new MediaStream([track]);
        slot.videoSender = slot.pc.addTrack(track, hostStream);
      }
    });
    await Promise.allSettled(updates);
  }

  setAudioEnabled(enabled: boolean): void {
    this.localStream?.getAudioTracks().forEach((track) => {
      track.enabled = enabled;
    });
  }

  setVideoEnabled(enabled: boolean): void {
    this.localStream?.getVideoTracks().forEach((track) => {
      track.enabled = enabled;
    });
  }

  restartIce(peerId: string): void {
    const slot = this.peers.get(peerId);
    if (!slot) return;
    try {
      slot.pc.restartIce();
      this.emit('connectionState', peerId, 'reconnecting');
    } catch (err) {
      console.warn(`[webrtc] Failed to restart ICE for ${peerId}:`, err);
    }
  }

  leave(): void {
    if (!this.joined) return;
    this.socket.off('signal:description', this.handleDescription);
    this.socket.off('signal:ice-candidate', this.handleIceCandidate);

    for (const peerId of Array.from(this.peers.keys())) {
      this.removePeer(peerId);
    }
    this.joined = false;
  }

  // ------------------------------------------------------------------
  // Internal Perfect Negotiation & RTCPeerConnection setup
  // ------------------------------------------------------------------

  private createPeerSlot(peerId: string): PeerSlot {
    const pc = new RTCPeerConnection({
      iceServers: this.iceServers,
      iceCandidatePoolSize: 2,
    });

    const remoteStream = new MediaStream();
    // Deterministic politeness rule: strictly one peer is polite in every pair
    const polite = this.selfPeerId.localeCompare(peerId) < 0;

    const slot: PeerSlot = {
      peerId,
      pc,
      remoteStream,
      polite,
      makingOffer: false,
      ignoreOffer: false,
      isSettingRemoteAnswerPending: false,
      audioSender: null,
      videoSender: null,
      iceRestartedOnce: false,
      iceRestartTimer: null,
    };

    this.peers.set(peerId, slot);
    this.emit('connectionState', peerId, 'connecting');

    // Attach existing local tracks right away so the first offer includes them.
    // If local user joined without camera/mic, add recvonly transceivers so we
    // still negotiate receiving audio/video from peers who do have media.
    const audioTrack = this.localStream?.getAudioTracks()[0] ?? null;
    const videoTrack = this.localStream?.getVideoTracks()[0] ?? null;

    if (audioTrack && this.localStream) {
      slot.audioSender = pc.addTrack(audioTrack, this.localStream);
    } else {
      pc.addTransceiver('audio', { direction: 'recvonly' });
    }

    if (videoTrack && this.localStream) {
      slot.videoSender = pc.addTrack(videoTrack, this.localStream);
    } else {
      pc.addTransceiver('video', { direction: 'recvonly' });
    }

    // Perfect Negotiation: triggered automatically whenever tracks/transceivers change
    pc.onnegotiationneeded = async () => {
      try {
        slot.makingOffer = true;
        // Calling setLocalDescription() with no args implicitly creates an offer (JSEP)
        await pc.setLocalDescription();
        if (!pc.localDescription) return;
        this.socket.emit('signal:description', {
          roomCode: this.roomCode,
          targetPeerId: peerId,
          description: {
            type: pc.localDescription.type,
            sdp: pc.localDescription.sdp,
          },
        });
      } catch (err) {
        console.warn(`[webrtc] negotiationneeded error with ${peerId}:`, err);
      } finally {
        slot.makingOffer = false;
      }
    };

    // Trickle ICE: forward each candidate to the target peer as soon as discovered
    pc.onicecandidate = ({ candidate }) => {
      if (!candidate || !candidate.candidate) return;
      const json = candidate.toJSON();
      this.socket.emit('signal:ice-candidate', {
        roomCode: this.roomCode,
        targetPeerId: peerId,
        candidate: {
          candidate: json.candidate ?? candidate.candidate,
          sdpMid: json.sdpMid ?? null,
          sdpMLineIndex: json.sdpMLineIndex ?? null,
          usernameFragment: json.usernameFragment ?? null,
        },
      });
    };

    // Incoming remote audio/video track
    pc.ontrack = ({ track, streams }) => {
      if (streams[0]) {
        for (const t of streams[0].getTracks()) {
          if (!slot.remoteStream.getTracks().some((existing) => existing.id === t.id)) {
            slot.remoteStream.addTrack(t);
          }
        }
      } else if (!slot.remoteStream.getTracks().some((existing) => existing.id === track.id)) {
        slot.remoteStream.addTrack(track);
      }
      // Clone reference so React state reliably re-renders when tracks arrive
      this.emit('remoteStream', peerId, slot.remoteStream);
    };

    // Connection state monitoring + automatic ICE restart on dropped paths
    const handleStateChange = () => {
      const state = pc.connectionState;
      const iceState = pc.iceConnectionState;

      let mapped: PeerConnectionStatus = 'connecting';
      if (state === 'connected' || iceState === 'connected' || iceState === 'completed') {
        mapped = 'connected';
        slot.iceRestartedOnce = false;
        if (slot.iceRestartTimer !== null) {
          window.clearTimeout(slot.iceRestartTimer);
          slot.iceRestartTimer = null;
        }
      } else if (state === 'disconnected' || iceState === 'disconnected') {
        mapped = 'reconnecting';
        // Give transient Wi-Fi hiccups 2.5s before forcing an ICE restart
        if (slot.iceRestartTimer === null && !slot.iceRestartedOnce) {
          slot.iceRestartTimer = window.setTimeout(() => {
            slot.iceRestartTimer = null;
            if (pc.iceConnectionState === 'disconnected' || pc.connectionState === 'disconnected') {
              slot.iceRestartedOnce = true;
              this.restartIce(peerId);
            }
          }, 2500);
        }
      } else if (state === 'failed' || iceState === 'failed') {
        if (!slot.iceRestartedOnce) {
          slot.iceRestartedOnce = true;
          this.restartIce(peerId);
          mapped = 'reconnecting';
        } else {
          mapped = 'failed';
        }
      }

      this.emit('connectionState', peerId, mapped);
    };

    pc.onconnectionstatechange = handleStateChange;
    pc.oniceconnectionstatechange = handleStateChange;

    return slot;
  }

  private async syncTracksToPeer(
    slot: PeerSlot,
    audioTrack: MediaStreamTrack | null,
    videoTrack: MediaStreamTrack | null
  ): Promise<void> {
    if (!this.localStream) return;
    try {
      if (audioTrack) {
        if (slot.audioSender) {
          await slot.audioSender.replaceTrack(audioTrack);
        } else {
          slot.audioSender = slot.pc.addTrack(audioTrack, this.localStream);
        }
      }
      if (videoTrack) {
        if (slot.videoSender) {
          await slot.videoSender.replaceTrack(videoTrack);
        } else {
          slot.videoSender = slot.pc.addTrack(videoTrack, this.localStream);
        }
      }
    } catch (err) {
      console.warn(`[webrtc] Failed syncing local tracks to ${slot.peerId}:`, err);
    }
  }

  private async onRemoteDescription(
    fromPeerId: string,
    description: { type: 'offer' | 'answer' | 'pranswer' | 'rollback'; sdp?: string }
  ): Promise<void> {
    // Ensure a peer slot exists if the remote offer races ahead of `peer:joined`
    const slot = this.peers.get(fromPeerId) ?? this.createPeerSlot(fromPeerId);
    const { pc } = slot;

    try {
      const readyForOffer =
        !slot.makingOffer &&
        (pc.signalingState === 'stable' || slot.isSettingRemoteAnswerPending);
      const offerCollision = description.type === 'offer' && !readyForOffer;

      slot.ignoreOffer = !slot.polite && offerCollision;
      if (slot.ignoreOffer) {
        return;
      }

      slot.isSettingRemoteAnswerPending = description.type === 'answer';

      // Set remote description (browser automatically rolls back on polite offer collision)
      await pc.setRemoteDescription(description as RTCSessionDescriptionInit);
      slot.isSettingRemoteAnswerPending = false;

      if (description.type === 'offer') {
        await pc.setLocalDescription();
        if (!pc.localDescription) return;
        this.socket.emit('signal:description', {
          roomCode: this.roomCode,
          targetPeerId: fromPeerId,
          description: {
            type: pc.localDescription.type,
            sdp: pc.localDescription.sdp,
          },
        });
      }
    } catch (err) {
      slot.isSettingRemoteAnswerPending = false;
      console.warn(`[webrtc] Error handling SDP from ${fromPeerId}:`, err);
    }
  }

  private async onRemoteIceCandidate(
    fromPeerId: string,
    candidate: RTCIceCandidateInit
  ): Promise<void> {
    const slot = this.peers.get(fromPeerId);
    if (!slot) return;

    try {
      await slot.pc.addIceCandidate(candidate);
    } catch (err) {
      // Errors on candidates belonging to an ignored colliding offer are expected
      if (!slot.ignoreOffer) {
        console.warn(`[webrtc] Error adding ICE candidate from ${fromPeerId}:`, err);
      }
    }
  }
}
