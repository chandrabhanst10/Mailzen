import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const envTestPath = resolve(import.meta.dirname, '..', '.env.test');
if (existsSync(envTestPath)) {
  process.loadEnvFile(envTestPath);
}

// Safe, fake defaults so tests also run in CI where .env.test does not exist.
const defaults: Record<string, string> = {
  NODE_ENV: 'test',
  MONGODB_URI: 'mongodb://127.0.0.1:27017/job_mailer_test',
  JWT_ACCESS_SECRET: 'test-access-secret-'.padEnd(80, 'x'),
  ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
  CLOUDINARY_CLOUD_NAME: 'test-cloud',
  CLOUDINARY_API_KEY: 'test-key',
  CLOUDINARY_API_SECRET: 'test-secret',
  SENDER_NAME: 'Test Sender',
  TZ_DISPLAY: 'Asia/Kolkata',
  DAILY_SEND_LIMIT: '100',
};
for (const [key, value] of Object.entries(defaults)) {
  if (process.env[key] === undefined || process.env[key] === '') process.env[key] = value;
}
