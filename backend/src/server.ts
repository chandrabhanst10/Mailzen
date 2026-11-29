import './instrument.js';
import { getEnv } from './config/env.js';
import { connectDb, disconnectDb } from './db/connect.js';
import { createApp } from './app.js';
import { logger } from './logger.js';
import { createCloudinaryStorage } from './services/storage.js';
import { createHttpRelay } from './services/mailRelay.js';
import { MailWorker } from './worker/mailWorker.js';

async function main(): Promise<void> {
  const env = getEnv();
  await connectDb(env.MONGODB_URI);
  logger.info('connected to MongoDB');

  const storage = createCloudinaryStorage({
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    apiSecret: env.CLOUDINARY_API_SECRET,
  });
  const relay = createHttpRelay();
  const app = createApp({ env, storage, relay });
  const worker = new MailWorker({
    relay,
    storage,
    encryptionKey: env.ENCRYPTION_KEY,
    senderName: env.SENDER_NAME,
  });
  worker.start();
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT }, 'server listening');
  });

  const shutdown = (signal: string): void => {
    logger.info({ signal }, 'shutting down');
    worker.stop();
    server.close(() => {
      void disconnectDb().finally(() => process.exit(0));
    });
  };
  process.on('SIGTERM', () => {
    shutdown('SIGTERM');
  });
  process.on('SIGINT', () => {
    shutdown('SIGINT');
  });
}

main().catch((err: unknown) => {
  logger.fatal({ err }, 'failed to start');
  process.exit(1);
});
