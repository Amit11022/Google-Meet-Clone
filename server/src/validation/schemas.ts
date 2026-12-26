import { z } from 'zod';

/**
 * Shared Zod schemas validating every REST body and Socket.IO event payload.
 * Rejecting malformed input at the boundary protects room state and MongoDB.
 */

export const RoomCodeSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9][a-z0-9-]{2,31}$/, 'Room code must be 3-32 lowercase letters, numbers, or hyphens.');

export const DisplayNameSchema = z
  .string()
  .trim()
  .min(2, 'Name must be at least 2 characters.')
  .max(60, 'Name must be 60 characters or fewer.');

export const RegisterSchema = z.object({
  name: DisplayNameSchema,
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.').max(128),
});

export const LoginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.').max(128),
});

export const GuestSchema = z.object({
  name: DisplayNameSchema,
});

export const CreateMeetingSchema = z.object({
  code: RoomCodeSchema.optional(),
  title: z.string().trim().min(1).max(100).optional(),
  waitingRoomEnabled: z.boolean().optional().default(true),
});

// Socket.IO event payload schemas
export const SocketRoomJoinSchema = z.object({
  roomCode: RoomCodeSchema,
  isMicOn: z.boolean().optional().default(true),
  isCameraOn: z.boolean().optional().default(false),
});

export const SocketRoomLeaveSchema = z.object({
  roomCode: RoomCodeSchema,
});

export const SocketMediaStateSchema = z.object({
  roomCode: RoomCodeSchema,
  isMicOn: z.boolean().optional(),
  isCameraOn: z.boolean().optional(),
  isSharingScreen: z.boolean().optional(),
  isHandRaised: z.boolean().optional(),
});

export const SocketDescriptionSchema = z.object({
  roomCode: RoomCodeSchema,
  targetPeerId: z.string().trim().min(1).max(128),
  description: z.object({
    type: z.enum(['offer', 'answer', 'pranswer', 'rollback']),
    sdp: z.string().max(200_000).optional(),
  }),
});

export const SocketIceCandidateSchema = z.object({
  roomCode: RoomCodeSchema,
  targetPeerId: z.string().trim().min(1).max(128),
  candidate: z.object({
    candidate: z.string().max(10_000),
    sdpMid: z.string().nullable().optional(),
    sdpMLineIndex: z.number().int().nullable().optional(),
    usernameFragment: z.string().nullable().optional(),
  }),
});

export const SocketChatSendSchema = z.object({
  roomCode: RoomCodeSchema,
  text: z.string().trim().min(1, 'Message cannot be empty.').max(1000, 'Message is too long.'),
});

export const SocketReactionSchema = z.object({
  roomCode: RoomCodeSchema,
  emoji: z.string().trim().min(1).max(8),
});

export const SocketHostTargetSchema = z.object({
  roomCode: RoomCodeSchema,
  targetPeerId: z.string().trim().min(1).max(128),
});

export const SocketHostWaitingRoomSchema = z.object({
  roomCode: RoomCodeSchema,
  enabled: z.boolean(),
});

export const SocketRecordingSchema = z.object({
  roomCode: RoomCodeSchema,
});
