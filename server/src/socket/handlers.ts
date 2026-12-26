import crypto from 'node:crypto';
import type { Server, Socket } from 'socket.io';
import type {
  ClientToServerEvents,
  ParticipantState,
  ServerToClientEvents,
  SocketAck,
  UserDTO,
} from '@meeting-point/shared';
import { MeetingModel } from '../models/Meeting.js';
import { verifyAuthToken } from '../middleware/auth.js';
import { env } from '../config/env.js';
import {
  SocketChatSendSchema,
  SocketDescriptionSchema,
  SocketHostTargetSchema,
  SocketHostWaitingRoomSchema,
  SocketIceCandidateSchema,
  SocketMediaStateSchema,
  SocketReactionSchema,
  SocketRecordingSchema,
  SocketRoomJoinSchema,
  SocketRoomLeaveSchema,
} from '../validation/schemas.js';
import { RoomManager } from './RoomManager.js';

export interface SocketData {
  user: UserDTO;
  roomCode?: string;
  lastChatAt?: number;
  lastReactionAt?: number;
}

export type TypedIO = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
export type TypedSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

const DISCONNECT_GRACE_MS = 15_000;
const CHAT_MIN_INTERVAL_MS = 250;
const REACTION_MIN_INTERVAL_MS = 400;

function fail(ack: ((res: SocketAck<never>) => void) | undefined, code: string, message: string) {
  ack?.({ ok: false, error: { code, message } });
}

function getWaitingChannel(roomCode: string): string {
  return `waiting:${roomCode}`;
}

/**
 * Registers Socket.IO authentication middleware and all room, signaling,
 * chat, waiting-room, host-control, and recording event handlers.
 */
export function registerSocketHandlers(io: TypedIO, roomManager: RoomManager): void {
  // Authenticate every WebSocket handshake using the same JWT secret as REST
  io.use((socket, next) => {
    const rawToken =
      typeof socket.handshake.auth?.token === 'string'
        ? socket.handshake.auth.token
        : typeof socket.handshake.headers.authorization === 'string'
        ? socket.handshake.headers.authorization.replace(/^Bearer\s+/i, '')
        : '';

    if (!rawToken) {
      next(new Error('AUTH_REQUIRED'));
      return;
    }

    try {
      const user = verifyAuthToken(rawToken);
      socket.data.user = user;
      next();
    } catch {
      next(new Error('INVALID_TOKEN'));
    }
  });

  io.on('connection', (socket) => {
    const user = socket.data.user;

    const requireHost = (
      roomCode: string,
      ack?: (res: SocketAck<never>) => void
    ) => {
      const room = roomManager.getRoom(roomCode);
      if (!room) {
        fail(ack, 'ROOM_NOT_FOUND', 'Room does not exist.');
        return null;
      }
      if (room.hostId !== user.id) {
        fail(ack, 'FORBIDDEN', 'Only the meeting host can perform this action.');
        socket.emit('room:error', {
          code: 'FORBIDDEN',
          message: 'Only the meeting host can perform this action.',
        });
        return null;
      }
      return room;
    };

    const emitWaitingList = (roomCode: string) => {
      const room = roomManager.getRoom(roomCode);
      if (!room) return;
      const host = room.participants.get(room.hostId);
      if (!host) return;
      io.to(host.socketId).emit('waiting:updated', {
        waiting: Array.from(room.waiting.values()),
      });
    };

    const leaveRoomCompletely = (roomCode: string) => {
      const room = roomManager.getRoom(roomCode);
      if (!room) return;

      roomManager.clearDisconnectTimer(roomCode, user.id);

      // Remove from waiting room if still waiting
      if (room.waiting.delete(user.id)) {
        socket.leave(getWaitingChannel(roomCode));
        emitWaitingList(roomCode);
      }

      const participant = room.participants.get(user.id);
      if (participant) {
        room.participants.delete(user.id);
        socket.leave(roomCode);
        socket.to(roomCode).emit('peer:left', { peerId: user.id, name: user.name });

        // If the host leaves while recording, automatically stop the room recording banner
        if (room.recording.isRecording && room.recording.startedBy === user.id) {
          room.recording = { isRecording: false };
          io.to(roomCode).emit('recording:updated', room.recording);
        }
      }

      if (socket.data.roomCode === roomCode) {
        socket.data.roomCode = undefined;
      }
      roomManager.cleanupIfEmpty(roomCode);
    };

    // ------------------------------------------------------------------
    // ROOM JOIN / LEAVE / RECONNECTION
    // ------------------------------------------------------------------
    socket.on('room:join', async (rawPayload, ack) => {
      const parsed = SocketRoomJoinSchema.safeParse(rawPayload);
      if (!parsed.success) {
        fail(ack, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid join request.');
        return;
      }

      const { roomCode, isMicOn, isCameraOn } = parsed.data;

      // Load meeting metadata from MongoDB if it exists; otherwise create on the fly
      // (first joiner becomes host so ad-hoc invite links always work smoothly).
      const existingMeeting = await MeetingModel.findOne({ code: roomCode }).lean();
      let hostId: string;
      let waitingRoomEnabled: boolean;
      let maxParticipants: number;

      if (existingMeeting) {
        hostId = existingMeeting.hostId;
        waitingRoomEnabled = existingMeeting.waitingRoomEnabled;
        maxParticipants = existingMeeting.maxParticipants;
      } else {
        const created = await MeetingModel.create({
          code: roomCode,
          title: 'Meeting',
          hostId: user.id,
          hostName: user.name,
          waitingRoomEnabled: true,
          maxParticipants: env.MAX_PARTICIPANTS_PER_ROOM,
        });
        hostId = created.hostId;
        waitingRoomEnabled = created.waitingRoomEnabled;
        maxParticipants = created.maxParticipants;
      }

      const room = roomManager.getOrCreateRoom({
        code: roomCode,
        hostId,
        waitingRoomEnabled,
        maxParticipants,
      });

      if (room.removedPeerIds.has(user.id)) {
        fail(ack, 'REMOVED', 'You were removed from this meeting by the host.');
        socket.emit('room:removed', {
          roomCode,
          reason: 'You were removed from this meeting by the host.',
        });
        return;
      }

      // Case 1: Reconnection recovery inside grace window
      const existing = room.participants.get(user.id);
      if (existing) {
        roomManager.clearDisconnectTimer(roomCode, user.id);
        existing.socketId = socket.id;
        existing.connected = true;
        existing.name = user.name;
        existing.isMicOn = isMicOn;
        existing.isCameraOn = isCameraOn;

        socket.data.roomCode = roomCode;
        await socket.join(roomCode);

        const snapshot = roomManager.toSnapshot(room, existing, true);
        socket.emit('room:joined', snapshot);
        socket.to(roomCode).emit('peer:reconnected', { participant: existing });
        ack?.({ ok: true, data: { status: 'joined', room: snapshot } });
        return;
      }

      // Enforce mesh participant ceiling
      if (room.participants.size >= room.maxParticipants) {
        fail(
          ack,
          'ROOM_FULL',
          `This room is full (maximum ${room.maxParticipants} participants in mesh mode).`
        );
        return;
      }

      const isHost = room.hostId === user.id;

      // Case 2: Waiting room gate for non-host guests when enabled
      if (!isHost && room.waitingRoomEnabled && user.role === 'guest') {
        room.waiting.set(user.id, {
          peerId: user.id,
          socketId: socket.id,
          name: user.name,
          role: user.role,
          requestedAt: new Date().toISOString(),
        });
        socket.data.roomCode = roomCode;
        await socket.join(getWaitingChannel(roomCode));
        socket.emit('room:waiting', {
          roomCode,
          message: 'Asking to be let in — waiting for the host to admit you.',
        });
        emitWaitingList(roomCode);
        ack?.({ ok: true, data: { status: 'waiting' } });
        return;
      }

      // Case 3: Immediate join
      const self: ParticipantState = {
        peerId: user.id,
        socketId: socket.id,
        name: user.name,
        role: user.role,
        isHost,
        isMicOn,
        isCameraOn,
        isSharingScreen: false,
        isHandRaised: false,
        connected: true,
        joinedAt: new Date().toISOString(),
      };

      room.participants.set(user.id, self);
      socket.data.roomCode = roomCode;
      await socket.join(roomCode);

      const snapshot = roomManager.toSnapshot(room, self, false);
      socket.emit('room:joined', snapshot);
      socket.to(roomCode).emit('peer:joined', { participant: self });
      ack?.({ ok: true, data: { status: 'joined', room: snapshot } });
    });

    socket.on('room:leave', (rawPayload) => {
      const parsed = SocketRoomLeaveSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      leaveRoomCompletely(parsed.data.roomCode);
    });

    // ------------------------------------------------------------------
    // MEDIA STATE (mic, camera, screen share, raise hand)
    // ------------------------------------------------------------------
    socket.on('peer:media-state', (rawPayload) => {
      const parsed = SocketMediaStateSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      const room = roomManager.getRoom(parsed.data.roomCode);
      const participant = room?.participants.get(user.id);
      if (!room || !participant) return;

      if (parsed.data.isMicOn !== undefined) participant.isMicOn = parsed.data.isMicOn;
      if (parsed.data.isCameraOn !== undefined) participant.isCameraOn = parsed.data.isCameraOn;
      if (parsed.data.isSharingScreen !== undefined) {
        participant.isSharingScreen = parsed.data.isSharingScreen;
      }
      if (parsed.data.isHandRaised !== undefined) {
        participant.isHandRaised = parsed.data.isHandRaised;
      }

      io.to(parsed.data.roomCode).emit('peer:media-state', {
        peerId: user.id,
        isMicOn: participant.isMicOn,
        isCameraOn: participant.isCameraOn,
        isSharingScreen: participant.isSharingScreen,
        isHandRaised: participant.isHandRaised,
      });
    });

    // ------------------------------------------------------------------
    // WEBRTC SIGNALING RELAY (used directly by MeshMediaEngine in Phase 4)
    // ------------------------------------------------------------------
    socket.on('signal:description', (rawPayload) => {
      const parsed = SocketDescriptionSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      const room = roomManager.getRoom(parsed.data.roomCode);
      if (!room || !room.participants.has(user.id)) return;
      const target = room.participants.get(parsed.data.targetPeerId);
      if (!target) return;

      io.to(target.socketId).emit('signal:description', {
        fromPeerId: user.id,
        description: parsed.data.description,
      });
    });

    socket.on('signal:ice-candidate', (rawPayload) => {
      const parsed = SocketIceCandidateSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      const room = roomManager.getRoom(parsed.data.roomCode);
      if (!room || !room.participants.has(user.id)) return;
      const target = room.participants.get(parsed.data.targetPeerId);
      if (!target) return;

      io.to(target.socketId).emit('signal:ice-candidate', {
        fromPeerId: user.id,
        candidate: parsed.data.candidate,
      });
    });

    // ------------------------------------------------------------------
    // CHAT & REACTIONS
    // ------------------------------------------------------------------
    socket.on('chat:send', (rawPayload, ack) => {
      const parsed = SocketChatSendSchema.safeParse(rawPayload);
      if (!parsed.success) {
        fail(ack, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Invalid chat message.');
        return;
      }

      const nowMs = Date.now();
      if (socket.data.lastChatAt && nowMs - socket.data.lastChatAt < CHAT_MIN_INTERVAL_MS) {
        fail(ack, 'RATE_LIMITED', 'You are sending messages too quickly.');
        return;
      }
      socket.data.lastChatAt = nowMs;

      const room = roomManager.getRoom(parsed.data.roomCode);
      if (!room || !room.participants.has(user.id)) {
        fail(ack, 'NOT_IN_ROOM', 'Join the room before sending messages.');
        return;
      }

      const msg = {
        id: crypto.randomUUID(),
        roomCode: parsed.data.roomCode,
        senderId: user.id,
        senderName: user.name,
        text: parsed.data.text,
        sentAt: new Date().toISOString(),
      };

      room.chatHistory.push(msg);
      if (room.chatHistory.length > env.MAX_CHAT_HISTORY) {
        room.chatHistory.shift();
      }

      io.to(parsed.data.roomCode).emit('chat:message', msg);
      ack?.({ ok: true, data: msg });
    });

    socket.on('reaction:send', (rawPayload) => {
      const parsed = SocketReactionSchema.safeParse(rawPayload);
      if (!parsed.success) return;
      const nowMs = Date.now();
      if (socket.data.lastReactionAt && nowMs - socket.data.lastReactionAt < REACTION_MIN_INTERVAL_MS) {
        return;
      }
      socket.data.lastReactionAt = nowMs;

      const room = roomManager.getRoom(parsed.data.roomCode);
      if (!room || !room.participants.has(user.id)) return;

      io.to(parsed.data.roomCode).emit('reaction:received', {
        id: crypto.randomUUID(),
        senderId: user.id,
        senderName: user.name,
        emoji: parsed.data.emoji,
        sentAt: new Date().toISOString(),
      });
    });

    // ------------------------------------------------------------------
    // SERVER-ENFORCED HOST CONTROLS
    // ------------------------------------------------------------------
    socket.on('host:admit', async (rawPayload, ack) => {
      const parsed = SocketHostTargetSchema.safeParse(rawPayload);
      if (!parsed.success) {
        fail(ack, 'VALIDATION_ERROR', 'Invalid admit payload.');
        return;
      }
      const room = requireHost(parsed.data.roomCode, ack);
      if (!room) return;

      const pending = room.waiting.get(parsed.data.targetPeerId);
      if (!pending) {
        fail(ack, 'NOT_WAITING', 'Participant is no longer in the waiting room.');
        return;
      }
      if (room.participants.size >= room.maxParticipants) {
        fail(ack, 'ROOM_FULL', `Room is full (max ${room.maxParticipants}).`);
        return;
      }

      room.waiting.delete(pending.peerId);
      const targetSocket = io.sockets.sockets.get(pending.socketId);
      if (!targetSocket) {
        emitWaitingList(room.code);
        fail(ack, 'PEER_OFFLINE', 'Participant disconnected before admission.');
        return;
      }

      const participant: ParticipantState = {
        peerId: pending.peerId,
        socketId: pending.socketId,
        name: pending.name,
        role: pending.role,
        isHost: false,
        isMicOn: true,
        isCameraOn: false,
        isSharingScreen: false,
        isHandRaised: false,
        connected: true,
        joinedAt: new Date().toISOString(),
      };

      room.participants.set(participant.peerId, participant);
      targetSocket.leave(getWaitingChannel(room.code));
      await targetSocket.join(room.code);

      const snapshot = roomManager.toSnapshot(room, participant, false);
      targetSocket.emit('room:joined', snapshot);
      targetSocket.to(room.code).emit('peer:joined', { participant });
      emitWaitingList(room.code);
      ack?.({ ok: true });
    });

    socket.on('host:deny', (rawPayload, ack) => {
      const parsed = SocketHostTargetSchema.safeParse(rawPayload);
      if (!parsed.success) {
        fail(ack, 'VALIDATION_ERROR', 'Invalid deny payload.');
        return;
      }
      const room = requireHost(parsed.data.roomCode, ack);
      if (!room) return;

      const pending = room.waiting.get(parsed.data.targetPeerId);
      if (!pending) {
        fail(ack, 'NOT_WAITING', 'Participant is not in the waiting room.');
        return;
      }

      room.waiting.delete(pending.peerId);
      const targetSocket = io.sockets.sockets.get(pending.socketId);
      if (targetSocket) {
        targetSocket.leave(getWaitingChannel(room.code));
        targetSocket.emit('room:denied', {
          roomCode: room.code,
          reason: 'The host declined your request to join.',
        });
      }
      emitWaitingList(room.code);
      ack?.({ ok: true });
    });

    socket.on('host:mute-request', (rawPayload, ack) => {
      const parsed = SocketHostTargetSchema.safeParse(rawPayload);
      if (!parsed.success) {
        fail(ack, 'VALIDATION_ERROR', 'Invalid mute request payload.');
        return;
      }
      const room = requireHost(parsed.data.roomCode, ack);
      if (!room) return;

      const target = room.participants.get(parsed.data.targetPeerId);
      if (!target) {
        fail(ack, 'NOT_IN_ROOM', 'Participant is not in the room.');
        return;
      }

      io.to(target.socketId).emit('host:mute-requested', {
        roomCode: room.code,
        hostName: user.name,
      });
      ack?.({ ok: true });
    });

    socket.on('host:remove', (rawPayload, ack) => {
      const parsed = SocketHostTargetSchema.safeParse(rawPayload);
      if (!parsed.success) {
        fail(ack, 'VALIDATION_ERROR', 'Invalid remove payload.');
        return;
      }
      const room = requireHost(parsed.data.roomCode, ack);
      if (!room) return;

      if (parsed.data.targetPeerId === user.id) {
        fail(ack, 'INVALID_TARGET', 'Host cannot remove themselves.');
        return;
      }

      const target = room.participants.get(parsed.data.targetPeerId);
      if (!target) {
        fail(ack, 'NOT_IN_ROOM', 'Participant is not in the room.');
        return;
      }

      room.removedPeerIds.add(target.peerId);
      room.participants.delete(target.peerId);
      roomManager.clearDisconnectTimer(room.code, target.peerId);

      const targetSocket = io.sockets.sockets.get(target.socketId);
      if (targetSocket) {
        targetSocket.leave(room.code);
        targetSocket.emit('room:removed', {
          roomCode: room.code,
          reason: 'You were removed from the meeting by the host.',
        });
      }

      io.to(room.code).emit('peer:left', { peerId: target.peerId, name: target.name });
      ack?.({ ok: true });
    });

    socket.on('host:set-waiting-room', async (rawPayload, ack) => {
      const parsed = SocketHostWaitingRoomSchema.safeParse(rawPayload);
      if (!parsed.success) {
        fail(ack, 'VALIDATION_ERROR', 'Invalid waiting room payload.');
        return;
      }
      const room = requireHost(parsed.data.roomCode, ack);
      if (!room) return;

      room.waitingRoomEnabled = parsed.data.enabled;
      await MeetingModel.updateOne(
        { code: room.code },
        { $set: { waitingRoomEnabled: parsed.data.enabled } }
      );
      io.to(room.code).emit('room:waiting-room-updated', {
        roomCode: room.code,
        enabled: parsed.data.enabled,
      });
      ack?.({ ok: true });
    });

    // ------------------------------------------------------------------
    // SERVER-ENFORCED RECORDING NOTICE
    // ------------------------------------------------------------------
    socket.on('recording:start', (rawPayload, ack) => {
      const parsed = SocketRecordingSchema.safeParse(rawPayload);
      if (!parsed.success) {
        fail(ack, 'VALIDATION_ERROR', 'Invalid recording request.');
        return;
      }
      const room = requireHost(parsed.data.roomCode, ack);
      if (!room) return;

      room.recording = {
        isRecording: true,
        startedBy: user.id,
        startedByName: user.name,
        startedAt: new Date().toISOString(),
      };
      io.to(room.code).emit('recording:updated', room.recording);
      ack?.({ ok: true });
    });

    socket.on('recording:stop', (rawPayload, ack) => {
      const parsed = SocketRecordingSchema.safeParse(rawPayload);
      if (!parsed.success) {
        fail(ack, 'VALIDATION_ERROR', 'Invalid recording request.');
        return;
      }
      const room = requireHost(parsed.data.roomCode, ack);
      if (!room) return;

      room.recording = { isRecording: false };
      io.to(room.code).emit('recording:updated', room.recording);
      ack?.({ ok: true });
    });

    // ------------------------------------------------------------------
    // DISCONNECT WITH RECONNECTION GRACE WINDOW
    // ------------------------------------------------------------------
    socket.on('disconnect', () => {
      const roomCode = socket.data.roomCode;
      if (!roomCode) return;
      const room = roomManager.getRoom(roomCode);
      if (!room) return;

      // Clean up waiting room entry immediately on disconnect
      if (room.waiting.delete(user.id)) {
        emitWaitingList(roomCode);
        roomManager.cleanupIfEmpty(roomCode);
        return;
      }

      const participant = room.participants.get(user.id);
      if (!participant || participant.socketId !== socket.id) return;

      participant.connected = false;
      socket.to(roomCode).emit('peer:disconnected', { peerId: user.id, temporary: true });

      roomManager.scheduleRemoval(roomCode, user.id, DISCONNECT_GRACE_MS, (removed) => {
        io.to(roomCode).emit('peer:left', { peerId: removed.peerId, name: removed.name });
        if (room.recording.isRecording && room.recording.startedBy === removed.peerId) {
          room.recording = { isRecording: false };
          io.to(roomCode).emit('recording:updated', room.recording);
        }
      });
    });
  });
}
