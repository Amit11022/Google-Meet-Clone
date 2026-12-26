import mongoose from 'mongoose';
import { env } from './env.js';

let memoryServer: { getUri: () => string; stop: () => Promise<boolean> } | null = null;

/**
 * Connects Mongoose to MongoDB.
 * - Uses `MONGODB_URI` when configured (Atlas or local MongoDB).
 * - If `USE_IN_MEMORY_DB=true` (or in tests without a URI), starts an ephemeral
 *   `mongodb-memory-server` so contributors can run the app with zero setup.
 */
export async function connectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 1) return;

  let uri = env.MONGODB_URI;

  if (env.USE_IN_MEMORY_DB || (!uri && env.NODE_ENV !== 'production')) {
    const { MongoMemoryServer } = await import('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    uri = memoryServer.getUri();
    console.log('[db] Started ephemeral in-memory MongoDB server');
  }

  if (!uri) {
    throw new Error('MONGODB_URI is required in production (or set USE_IN_MEMORY_DB=true for dev).');
  }

  await mongoose.connect(uri);
  console.log('[db] Connected to MongoDB');
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
}
