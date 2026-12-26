import { Router } from 'express';
import type { MeetingDTO } from '@meeting-point/shared';
import { MeetingModel } from '../models/Meeting.js';
import { CreateMeetingSchema, RoomCodeSchema } from '../validation/schemas.js';
import { requireAuth } from '../middleware/auth.js';
import { env } from '../config/env.js';

export const meetingsRouter = Router();

const LETTERS = 'abcdefghijkmnpqrstuvwxyz';

function randomGroup(length: number): string {
  let out = '';
  for (let i = 0; i < length; i++) {
    out += LETTERS[Math.floor(Math.random() * LETTERS.length)];
  }
  return out;
}

function generateCode(): string {
  return `${randomGroup(3)}-${randomGroup(4)}-${randomGroup(3)}`;
}

function toDTO(doc: {
  code: string;
  title: string;
  hostId: string;
  hostName: string;
  waitingRoomEnabled: boolean;
  maxParticipants: number;
  createdAt: Date;
}): MeetingDTO {
  return {
    code: doc.code,
    title: doc.title,
    hostId: doc.hostId,
    hostName: doc.hostName,
    waitingRoomEnabled: doc.waitingRoomEnabled,
    maxParticipants: doc.maxParticipants,
    createdAt: doc.createdAt.toISOString(),
  };
}

/**
 * List meetings hosted by the current authenticated user.
 */
meetingsRouter.get('/', requireAuth, async (req, res) => {
  const docs = await MeetingModel.find({ hostId: req.user!.id })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();
  res.json({ meetings: docs.map(toDTO) });
});

/**
 * Create a new meeting room owned by the authenticated user (or guest).
 */
meetingsRouter.post('/', requireAuth, async (req, res) => {
  const parsed = CreateMeetingSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({
      error: {
        code: 'VALIDATION_ERROR',
        message: parsed.error.issues[0]?.message ?? 'Invalid meeting options.',
      },
    });
    return;
  }

  let code = parsed.data.code ?? generateCode();
  // Ensure generated code does not collide
  if (!parsed.data.code) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const exists = await MeetingModel.exists({ code });
      if (!exists) break;
      code = generateCode();
    }
  } else {
    const exists = await MeetingModel.exists({ code });
    if (exists) {
      res.status(409).json({
        error: { code: 'ROOM_EXISTS', message: 'A meeting with that code already exists.' },
      });
      return;
    }
  }

  const created = await MeetingModel.create({
    code,
    title: parsed.data.title ?? 'Instant Meeting',
    hostId: req.user!.id,
    hostName: req.user!.name,
    waitingRoomEnabled: parsed.data.waitingRoomEnabled,
    maxParticipants: env.MAX_PARTICIPANTS_PER_ROOM,
  });

  res.status(201).json({ meeting: toDTO(created) });
});

/**
 * Fetch metadata for a meeting code (public so lobby can show title & waiting room status).
 */
meetingsRouter.get('/:code', async (req, res) => {
  const parsedCode = RoomCodeSchema.safeParse(req.params.code);
  if (!parsedCode.success) {
    res.status(400).json({
      error: { code: 'INVALID_CODE', message: 'Invalid meeting code format.' },
    });
    return;
  }

  const doc = await MeetingModel.findOne({ code: parsedCode.data }).lean();
  if (!doc) {
    res.status(404).json({
      error: { code: 'NOT_FOUND', message: 'Meeting not found.' },
    });
    return;
  }

  res.json({ meeting: toDTO(doc) });
});
