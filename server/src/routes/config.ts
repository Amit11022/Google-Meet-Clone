import { Router } from 'express';
import type { IceConfigResponseDTO } from '@meeting-point/shared';
import { buildIceServers, env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';

export const configRouter = Router();

/**
 * Returns WebRTC ICE server configuration (STUN/TURN) sourced from `.env`.
 * Protected by auth so TURN credentials are not scraped by anonymous bots.
 */
configRouter.get('/ice', requireAuth, (_req, res) => {
  const response: IceConfigResponseDTO = {
    iceServers: buildIceServers(),
    maxFileSizeBytes: env.MAX_FILE_SIZE_BYTES,
  };
  res.json(response);
});
