import type { IceServerConfig } from '@meeting-point/shared';

export type PeerConnectionStatus = 'new' | 'connecting' | 'connected' | 'reconnecting' | 'failed';

export interface MediaEngineEvents {
  /** Fired whenever a remote peer provides or updates its MediaStream. */
  remoteStream: (peerId: string, stream: MediaStream) => void;
  /** Fired when a remote peer disconnects/leaves and its stream is cleaned up. */
  remoteStreamRemoved: (peerId: string) => void;
  /** Fired when a peer's ICE/RTCPeerConnection status transitions. */
  connectionState: (peerId: string, status: PeerConnectionStatus) => void;
}

/**
 * Abstract media transport contract.
 *
 * UI components and hooks talk ONLY to this interface — never directly to
 * `RTCPeerConnection`. That way we can run `MeshMediaEngine` (P2P up to 6 peers)
 * today and later swap in a `MediasoupMediaEngine` (SFU) with minimal changes.
 */
export interface MediaEngine {
  /** Initialize signaling hooks and connect to any peers already in the room. */
  join(params: {
    roomCode: string;
    selfPeerId: string;
    iceServers: IceServerConfig[];
    existingPeerIds: string[];
  }): void;

  /** Connect to a newly joined remote peer. */
  addPeer(peerId: string): void;

  /** Tear down the connection to a remote peer who left. */
  removePeer(peerId: string): void;

  /** Attach or update the local camera/microphone stream sent to peers. */
  setLocalStream(stream: MediaStream | null): void;

  /** Swap the outgoing video track (used in Phase 5 for screen sharing via replaceTrack). */
  replaceVideoTrack(track: MediaStreamTrack | null): Promise<void>;

  /** Enable/disable outgoing audio track(s) without renegotiation. */
  setAudioEnabled(enabled: boolean): void;

  /** Enable/disable outgoing video track(s) without renegotiation. */
  setVideoEnabled(enabled: boolean): void;

  /** Trigger manual ICE restart for a peer experiencing network trouble. */
  restartIce(peerId: string): void;

  /** Close all peer connections and detach signaling listeners. */
  leave(): void;

  /** Subscribe to engine lifecycle events; returns an unsubscribe function. */
  on<K extends keyof MediaEngineEvents>(event: K, listener: MediaEngineEvents[K]): () => void;
}
