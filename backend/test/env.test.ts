import { describe, expect, it } from 'vitest';
import { parseEnv } from '../src/config/env.js';

const valid = {
  MONGODB_URI: 'mongodb+srv://u:p@cluster.example.net/job_mailer',
  JWT_ACCESS_SECRET: 'a'.repeat(86),
  ENCRYPTION_KEY: Buffer.alloc(32, 1).toString('base64'),
  CLOUDINARY_CLOUD_NAME: 'c',
  CLOUDINARY_API_KEY: 'k',
  CLOUDINARY_API_SECRET: 's',
};

describe('parseEnv', () => {
  it('accepts a valid environment and applies defaults', () => {
    const env = parseEnv(valid);
    expect(env.PORT).toBe(4000);
    expect(env.DAILY_SEND_LIMIT).toBe(100);
    expect(env.TZ_DISPLAY).toBe('Asia/Kolkata');
    expect(env.SENTRY_DSN).toBeUndefined();
  });

  it('rejects a placeholder MongoDB URI', () => {
    expect(() => parseEnv({ ...valid, MONGODB_URI: '<FILL>' })).toThrow(/MONGODB_URI/);
  });

  it('rejects an encryption key that is not 32 bytes', () => {
    const bad = Buffer.alloc(16, 1).toString('base64');
    expect(() => parseEnv({ ...valid, ENCRYPTION_KEY: bad })).toThrow(/ENCRYPTION_KEY/);
  });

  it('treats an empty SENTRY_DSN as disabled', () => {
    expect(parseEnv({ ...valid, SENTRY_DSN: '' }).SENTRY_DSN).toBeUndefined();
  });
});
