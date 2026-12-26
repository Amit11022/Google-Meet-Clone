import type {
  ChatMessageDTO,
  ParticipantState,
  RecordingStateDTO,
  RoomJoinedPayload,
  WaitingParticipant,
} from '@meeting-point/shared';

export interface ActiveRoom {
  code: string;
  hostId: string;
  waitingRoomEnabled: boolean;
  maxParticipants: number;
  startedAt: string;
  participants: Map<string, ParticipantState>;
  waiting: Map<string, WaitingParticipant>;
  removedPeerIds: Set<string>;
  chatHistory: ChatMessageDTO[];
  recording: RecordingStateDTO;
}

/**
 * In-memory live room registry for a single Node.js signaling instance.
 * Tracks active participants, waiting-room queues, host authority, chat buffer,
 * and recording status. MongoDB stores durable meeting metadata separately.
 */
export class RoomManager {
  private readonly rooms = new Map<string, ActiveRoom>();
  // Tracks disconnect grace timers so brief network drops can reconnect cleanly
  private readonly disconnectTimers = new Map<string, NodeJS.Timeout>();

  getRoom(code: string): ActiveRoom | undefined {
    return this.rooms.get(code);
  }

  getOrCreateRoom(params: {
    code: string;
    hostId: string;
    waitingRoomEnabled: boolean;
    maxParticipants: number;
  }): ActiveRoom {
    const existing = this.rooms.get(params.code);
    if (existing) return existing;

    const room: ActiveRoom = {
      code: params.code,
      hostId: params.hostId,
      waitingRoomEnabled: params.waitingRoomEnabled,
      maxParticipants: params.maxParticipants,
      startedAt: new Date().toISOString(),
      participants: new Map(),
      waiting: new Map(),
      removedPeerIds: new Set(),
      chatHistory: [],
      recording: { isRecording: false },
    };
    this.rooms.set(params.code, room);
    return room;
  }

  isHost(roomCode: string, peerId: string): boolean {
    const room = this.rooms.get(roomCode);
    return Boolean(room && room.hostId === peerId);
  }

  clearDisconnectTimer(roomCode: string, peerId: string): void {
    const key = `${roomCode}:${peerId}`;
    const timer = this.disconnectTimers.get(key);
    if (timer) {
      clearTimeout(timer);
      this.disconnectTimers.delete(key);
    }
  }

  scheduleRemoval(
    roomCode: string,
    peerId: string,
    delayMs: number,
    onExpire: (removed: ParticipantState) => void
  ): void {
    const key = `${roomCode}:${peerId}`;
    this.clearDisconnectTimer(roomCode, peerId);
    const timer = setTimeout(() => {
      this.disconnectTimers.delete(key);
      const room = this.rooms.get(roomCode);
      const participant = room?.participants.get(peerId);
      if (!room || !participant || participant.connected) return;
      room.participants.delete(peerId);
      onExpire(participant);
      this.cleanupIfEmpty(roomCode);
    }, delayMs);
    this.disconnectTimers.set(key, timer);
  }

  toSnapshot(room: ActiveRoom, self: ParticipantState, reconnected: boolean): RoomJoinedPayload {
    return {
      roomCode: room.code,
      hostId: room.hostId,
      self,
      participants: Array.from(room.participants.values()),
      waiting: self.isHost ? Array.from(room.waiting.values()) : [],
      chatHistory: room.chatHistory,
      recording: room.recording,
      waitingRoomEnabled: room.waitingRoomEnabled,
      startedAt: room.startedAt,
      reconnected,
    };
  }

  cleanupIfEmpty(roomCode: string): void {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    if (room.participants.size === 0 && room.waiting.size === 0) {
      this.rooms.delete(roomCode);
    }
  }

  /** Clear all timers during graceful server shutdown or tests. */
  dispose(): void {
    for (const timer of this.disconnectTimers.values()) {
      clearTimeout(timer);
    }
    this.disconnectTimers.clear();
    this.rooms.clear();
  }
}
