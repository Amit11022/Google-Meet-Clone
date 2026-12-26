import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import type { IceServerConfig } from '@meeting-point/shared';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// Load `.env` from the repository root regardless of where the process starts
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173,http://127.0.0.1:5173'),
  MONGODB_URI: z.string().optional().default(''),
  USE_IN_MEMORY_DB: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  GUEST_JWT_EXPIRES_IN: z.string().default('12h'),
  MAX_PARTICIPANTS_PER_ROOM: z.coerce.number().int().min(2).max(12).default(6),
  MAX_CHAT_HISTORY: z.coerce.number().int().min(10).max(1000).default(200),
  MAX_FILE_SIZE_BYTES: z.coerce.number().int().positive().default(26_214_400),
  STUN_URLS: z.string().default('stun:stun.l.google.com:19302,stun:stun1.l.google.com:19302'),
  TURN_URLS: z.string().optional().default(''),
  TURN_USERNAME: z.string().optional().default(''),
  TURN_CREDENTIAL: z.string().optional().default(''),
});

const parsed = EnvSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  throw new Error('Missing or invalid environment variables. Copy .env.example to .env.');
}

export const env = {
  ...parsed.data,
  allowedOrigins: parsed.data.CLIENT_ORIGIN.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
};

/**
 * Builds the WebRTC ICE server list from `.env` so TURN credentials
 * are never hardcoded in frontend source files.
 */
export function buildIceServers(): IceServerConfig[] {
  const servers: IceServerConfig[] = [];

  const stunUrls = env.STUN_URLS.split(',')
    .map((u) => u.trim())
    .filter(Boolean);
  if (stunUrls.length > 0) {
    servers.push({ urls: stunUrls });
  }

  const turnUrls = env.TURN_URLS.split(',')
    .map((u) => u.trim())
    .filter(Boolean);
  if (turnUrls.length > 0) {
    const turnConfig: IceServerConfig = { urls: turnUrls };
    if (env.TURN_USERNAME) turnConfig.username = env.TURN_USERNAME;
    if (env.TURN_CREDENTIAL) turnConfig.credential = env.TURN_CREDENTIAL;
    servers.push(turnConfig);
  }

  return servers;
}
