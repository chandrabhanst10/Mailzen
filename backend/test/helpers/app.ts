import request from 'supertest';
import type { Express } from 'express';
import { createApp, type AppDeps } from '../../src/app.js';
import { getEnv } from '../../src/config/env.js';
import { createSingleUser } from '../../src/services/users.js';
import { str } from './http.js';
import { FakeRelay, FakeStorage } from './fakes.js';

export const TEST_NAME = 'Asha Verma';
export const TEST_EMAIL = 'me@example.com';
export const TEST_PASSWORD = 'vX9#mailer-unique';

export function buildApp(overrides: Partial<AppDeps> = {}): Express {
  return createApp({
    env: getEnv(),
    storage: new FakeStorage(),
    relay: new FakeRelay(),
    ...overrides,
  });
}

export async function seedAndLogin(
  app: Express,
  deviceName = 'Test iPhone · Expo Go',
): Promise<{ accessToken: string; refreshToken: string; userId: string }> {
  const user = await createSingleUser(TEST_NAME, TEST_EMAIL, TEST_PASSWORD);
  const res = await request(app)
    .post('/v1/auth/login')
    .send({ email: TEST_EMAIL, password: TEST_PASSWORD, deviceName });
  if (res.status !== 200) throw new Error(`login failed: ${res.status}`);
  return {
    accessToken: str(res.body, 'accessToken'),
    refreshToken: str(res.body, 'refreshToken'),
    userId: user.id,
  };
}
