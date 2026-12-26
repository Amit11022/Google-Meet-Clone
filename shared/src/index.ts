/**
 * Shared TypeScript contracts for Meeting Point.
 * Both `server/` and `client/` import from `@meeting-point/shared` so REST DTOs
 * and Socket.IO event names/payloads never drift out of sync.
 */

export type UserRole = 'user' | 'guest';

export interface UserDTO {
  id: string;
  name: string;
  email?: string;
  role: UserRole;
}

export interface AuthResponseDTO {
  token: string;
  user: UserDTO;
}

export interface MeetingDTO {
  code: string;
  title: string;
  hostId: string;
  hostName: string;
  waitingRoomEnabled: boolean;
  maxParticipants: number;
  createdAt: string;
}

export interface IceServerConfig {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface IceConfigResponseDTO {
  iceServers: IceServerConfig[];
  maxFileSizeBytes: number;
}

export interface ParticipantState {
  peerId: string; // Matches authenticated userId / guestId
  socketId: string;
  name: string;
  role: UserRole;
  isHost: boolean;
  isMicOn: boolean;
  isCameraOn: boolean;
  isSharingScreen: boolean;
  isHandRaised: boolean;
  connected: boolean;
  joinedAt: string;
}

export interface WaitingParticipant {
  peerId: string;
  socketId: string;
  name: string;
  role: UserRole;
  requestedAt: string;
}

export interface ChatMessageDTO {
  id: string;
  roomCode: string;
  senderId: string;
  senderName: string;
  text: string;
  sentAt: string;
}

export interface RecordingStateDTO {
  isRecording: boolean;
  startedBy?: string;
  startedByName?: string;
  startedAt?: string;
}

export interface SocketAck<T = undefined> {
  ok: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
  };
}

/** Room snapshot emitted when a participant joins or reconnects. */
export interface RoomJoinedPayload {
  roomCode: string;
  hostId: string;
  self: ParticipantState;
  participants: ParticipantState[];
  waiting: WaitingParticipant[];
  chatHistory: ChatMessageDTO[];
  recording: RecordingStateDTO;
  waitingRoomEnabled: boolean;
  startedAt: string;
  reconnected: boolean;
}

/** Signaling payloads (used directly in Phase 4+). */
export interface SignalDescriptionPayload {
  roomCode: string;
  targetPeerId: string;
  description: {
    type: 'offer' | 'answer' | 'pranswer' | 'rollback';
    sdp?: string;
  };
}

export interface SignalIceCandidatePayload {
  roomCode: string;
  targetPeerId: string;
  candidate: {
    candidate: string;
    sdpMid?: string | null;
    sdpMLineIndex?: number | null;
    usernameFragment?: string | null;
  };
}

/** Client → Server event map */
export interface ClientToServerEvents {
  'room:join': (
    payload: {
      roomCode: string;
      isMicOn?: boolean;
      isCameraOn?: boolean;
    },
    ack?: (res: SocketAck<{ status: 'joined' | 'waiting'; room?: RoomJoinedPayload }>) => void
  ) => void;
  'room:leave': (payload: { roomCode: string }) => void;
  'peer:media-state': (payload: {
    roomCode: string;
    isMicOn?: boolean;
    isCameraOn?: boolean;
    isSharingScreen?: boolean;
    isHandRaised?: boolean;
  }) => void;
  'signal:description': (payload: SignalDescriptionPayload) => void;
  'signal:ice-candidate': (payload: SignalIceCandidatePayload) => void;
  'chat:send': (
    payload: { roomCode: string; text: string },
    ack?: (res: SocketAck<ChatMessageDTO>) => void
  ) => void;
  'reaction:send': (payload: { roomCode: string; emoji: string }) => void;
  'host:admit': (
    payload: { roomCode: string; targetPeerId: string },
    ack?: (res: SocketAck) => void
  ) => void;
  'host:deny': (
    payload: { roomCode: string; targetPeerId: string },
    ack?: (res: SocketAck) => void
  ) => void;
  'host:mute-request': (
    payload: { roomCode: string; targetPeerId: string },
    ack?: (res: SocketAck) => void
  ) => void;
  'host:remove': (
    payload: { roomCode: string; targetPeerId: string },
    ack?: (res: SocketAck) => void
  ) => void;
  'host:set-waiting-room': (
    payload: { roomCode: string; enabled: boolean },
    ack?: (res: SocketAck) => void
  ) => void;
  'recording:start': (payload: { roomCode: string }, ack?: (res: SocketAck) => void) => void;
  'recording:stop': (payload: { roomCode: string }, ack?: (res: SocketAck) => void) => void;
}

/** Server → Client event map */
export interface ServerToClientEvents {
  'room:joined': (payload: RoomJoinedPayload) => void;
  'room:waiting': (payload: { roomCode: string; message: string }) => void;
  'room:denied': (payload: { roomCode: string; reason: string }) => void;
  'room:removed': (payload: { roomCode: string; reason: string }) => void;
  'room:error': (payload: { code: string; message: string }) => void;
  'room:waiting-room-updated': (payload: { roomCode: string; enabled: boolean }) => void;
  'peer:joined': (payload: { participant: ParticipantState }) => void;
  'peer:reconnected': (payload: { participant: ParticipantState }) => void;
  'peer:disconnected': (payload: { peerId: string; temporary: boolean }) => void;
  'peer:left': (payload: { peerId: string; name: string }) => void;
  'peer:media-state': (payload: {
    peerId: string;
    isMicOn: boolean;
    isCameraOn: boolean;
    isSharingScreen: boolean;
    isHandRaised: boolean;
  }) => void;
  'waiting:updated': (payload: { waiting: WaitingParticipant[] }) => void;
  'signal:description': (payload: {
    fromPeerId: string;
    description: SignalDescriptionPayload['description'];
  }) => void;
  'signal:ice-candidate': (payload: {
    fromPeerId: string;
    candidate: SignalIceCandidatePayload['candidate'];
  }) => void;
  'chat:message': (payload: ChatMessageDTO) => void;
  'reaction:received': (payload: {
    id: string;
    senderId: string;
    senderName: string;
    emoji: string;
    sentAt: string;
  }) => void;
  'host:mute-requested': (payload: { roomCode: string; hostName: string }) => void;
  'recording:updated': (payload: RecordingStateDTO) => void;
}
