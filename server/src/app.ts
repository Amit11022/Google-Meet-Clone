import http from 'node:http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@meeting-point/shared';
import { env } from './config/env.js';
import { authRouter } from './routes/auth.js';
import { meetingsRouter } from './routes/meetings.js';
import { configRouter } from './routes/config.js';
import { RoomManager } from './socket/RoomManager.js';
import { registerSocketHandlers, type SocketData } from './socket/handlers.js';

/**
 * Factory creating the Express + HTTP + Socket.IO server without starting it,
 * so Vitest integration tests can spin up isolated server instances cleanly.
 */
export function createAppServer() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: (origin, callback) => {
        // Allow same-origin/non-browser tools (curl, tests) and configured origins
        if (!origin || env.allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(new Error(`CORS origin blocked: ${origin}`));
        }
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '100kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'meeting-point-server', time: new Date().toISOString() });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/meetings', meetingsRouter);
  app.use('/api/config', configRouter);

  // Global error handler
  app.use(
    (
      err: Error,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction
    ) => {
      console.error('[server] Unhandled error:', err.message);
      res.status(500).json({
        error: { code: 'INTERNAL_ERROR', message: 'An unexpected server error occurred.' },
      });
    }
  );

  const httpServer = http.createServer(app);
  const io = new Server<
    ClientToServerEvents,
    ServerToClientEvents,
    Record<string, never>,
    SocketData
  >(httpServer, {
    cors: {
      origin: env.allowedOrigins,
      credentials: true,
    },
    maxHttpBufferSize: 1e6,
  });

  const roomManager = new RoomManager();
  registerSocketHandlers(io, roomManager);

  return { app, httpServer, io, roomManager };
}
