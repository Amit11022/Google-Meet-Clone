import { connectDatabase, disconnectDatabase } from './config/db.js';
import { env } from './config/env.js';
import { createAppServer } from './app.js';

async function main() {
  await connectDatabase();
  const { httpServer, io, roomManager } = createAppServer();

  httpServer.listen(env.PORT, () => {
    console.log(`[server] Meeting Point backend listening on http://localhost:${env.PORT}`);
    console.log(`[server] Allowed origins: ${env.allowedOrigins.join(', ')}`);
  });

  const shutdown = async () => {
    console.log('[server] Shutting down gracefully...');
    roomManager.dispose();
    io.close();
    httpServer.close();
    await disconnectDatabase();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error('[server] Fatal startup error:', err);
  process.exit(1);
});
