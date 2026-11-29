import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import type { Express } from 'express';
import { User } from '../src/models/User.js';
import { Session } from '../src/models/Session.js';
import { Designation } from '../src/models/Designation.js';
import { Template } from '../src/models/Template.js';
import { Send } from '../src/models/Send.js';
import { LoginEvent } from '../src/models/LoginEvent.js';
import { getEnv, type Env } from '../src/config/env.js';
import { MailWorker } from '../src/worker/mailWorker.js';
import { RESET_CODE_TTL_MS, RESET_RESEND_COOLDOWN_MS } from '../src/services/account.js';
import { clearTestDb, startTestDb, stopTestDb } from './helpers/db.js';
import { at, errCode, str } from './helpers/http.js';
import { buildApp, TEST_PASSWORD } from './helpers/app.js';
import { FAKE_RELAY_SECRET, FakeRelay, FakeStorage } from './helpers/fakes.js';
import { prepareSending, SCRIPT_URL } from './helpers/sending.js';

const device = 'Test iPhone · Expo Go';
const NEW_PASSWORD = 'Another#Strong-2026';

/** The server's own relay (used for reset codes) points at the fake. */
const envWith = (extra: Partial<Env> = {}): Env => ({
  ...getEnv(),
  APPS_SCRIPT_URL: SCRIPT_URL,
  APPS_SCRIPT_SECRET: FAKE_RELAY_SECRET,
  ALLOW_REGISTRATION: true,
  ...extra,
});

const register = (app: Express, over: Record<string, string> = {}) =>
  request(app)
    .post('/v1/auth/register')
    .send({
      name: 'Asha Verma',
      email: 'Asha@Example.com',
      password: TEST_PASSWORD,
      deviceName: device,
      ...over,
    });

const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('account: register, profile, delete, password reset', () => {
  beforeAll(startTestDb);
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  describe('register', () => {
    it('creates the account, signs in and returns the public user', async () => {
      const app = buildApp({ env: envWith() });
      const res = await register(app);
      expect(res.status).toBe(201);
      expect(at(res.body, 'user.email')).toBe('asha@example.com');
      expect(at(res.body, 'user.name')).toBe('Asha Verma');
      expect(at(res.body, 'user.passwordHash')).toBeUndefined();
      expect(str(res.body, 'refreshToken')).toHaveLength(64);

      const me = await request(app)
        .get('/v1/auth/me')
        .set(bearer(str(res.body, 'accessToken')));
      expect(me.status).toBe(200);
      expect(at(me.body, 'user.email')).toBe('asha@example.com');

      expect(await Session.countDocuments()).toBe(1);
      expect((await LoginEvent.findOne())?.success).toBe(true);
      const stored = await User.findOne();
      expect(stored?.passwordHash.startsWith('$argon2id$')).toBe(true);
    });

    it('rejects a duplicate email (any case) with EMAIL_TAKEN', async () => {
      const app = buildApp({ env: envWith() });
      await register(app);
      const res = await register(app, { email: 'ASHA@example.com' });
      expect(res.status).toBe(409);
      expect(errCode(res)).toBe('EMAIL_TAKEN');
      expect(await User.countDocuments()).toBe(1);
    });

    it('applies the password policy and validates the input', async () => {
      const app = buildApp({ env: envWith() });
      const weak = await register(app, { password: 'qwerty123' });
      expect(errCode(weak)).toBe('WEAK_PASSWORD');
      const short = await register(app, { password: 'Ab1#' });
      expect(errCode(short)).toBe('WEAK_PASSWORD');
      const noName = await register(app, { name: '   ' });
      expect(errCode(noName)).toBe('VALIDATION_ERROR');
      const badEmail = await register(app, { email: 'not-an-email' });
      expect(errCode(badEmail)).toBe('VALIDATION_ERROR');
      expect(await User.countDocuments()).toBe(0);
    });

    it('is refused when ALLOW_REGISTRATION is false', async () => {
      const app = buildApp({ env: envWith({ ALLOW_REGISTRATION: false }) });
      const res = await register(app);
      expect(res.status).toBe(403);
      expect(errCode(res)).toBe('REGISTRATION_CLOSED');
    });

    it('allows 5 sign-ups per hour per IP', async () => {
      const app = buildApp({ env: envWith() });
      for (let i = 0; i < 5; i++) {
        expect((await register(app, { email: `u${i}@example.com` })).status).toBe(201);
      }
      const sixth = await register(app, { email: 'u6@example.com' });
      expect(sixth.status).toBe(429);
    });

    it('keeps each account’s data separate', async () => {
      const app = buildApp({ env: envWith() });
      const a = str((await register(app)).body, 'accessToken');
      const b = str(
        (await register(app, { email: 'ravi@example.com', name: 'Ravi' })).body,
        'accessToken',
      );
      await request(app).post('/v1/designations').set(bearer(a)).send({ name: 'Backend Dev' });
      const bList = await request(app).get('/v1/designations').set(bearer(b));
      expect(bList.body).toEqual([]);
      // Same name is fine for a different account.
      const bCreate = await request(app)
        .post('/v1/designations')
        .set(bearer(b))
        .send({ name: 'Backend Dev' });
      expect(bCreate.status).toBe(201);
    });
  });

  describe('profile', () => {
    it('updates the name and trims it', async () => {
      const app = buildApp({ env: envWith() });
      const token = str((await register(app)).body, 'accessToken');
      const res = await request(app)
        .patch('/v1/auth/me')
        .set(bearer(token))
        .send({ name: '  Asha V.  ' });
      expect(res.status).toBe(200);
      expect(at(res.body, 'user.name')).toBe('Asha V.');
      const bad = await request(app).patch('/v1/auth/me').set(bearer(token)).send({ name: '' });
      expect(errCode(bad)).toBe('VALIDATION_ERROR');
    });

    it('needs a valid access token', async () => {
      const app = buildApp({ env: envWith() });
      expect((await request(app).get('/v1/auth/me')).status).toBe(401);
      const res = await request(app).get('/v1/auth/me').set(bearer('not.a.jwt'));
      expect(errCode(res)).toBe('UNAUTHORIZED');
    });

    it('uses the account name as the email sender name', async () => {
      const relay = new FakeRelay();
      const storage = new FakeStorage();
      const app = buildApp({ env: envWith(), relay, storage });
      const token = str((await register(app)).body, 'accessToken');
      const { designationId } = await prepareSending(app, bearer(token));
      await request(app).post('/v1/sends').set(bearer(token)).send({
        hrEmail: 'hr@acme.com',
        company: 'Acme',
        designationId,
        clientRequestId: randomUUID(),
      });
      const worker = new MailWorker({
        relay,
        storage,
        encryptionKey: getEnv().ENCRYPTION_KEY,
        senderName: 'Fallback Name',
      });
      await worker.tick(new Date());
      expect(relay.sent[0]?.senderName).toBe('Asha Verma');
    });
  });

  describe('delete account', () => {
    it('needs the password, then removes the account, its data and resume files', async () => {
      const storage = new FakeStorage();
      const app = buildApp({ env: envWith(), storage });
      const token = str((await register(app)).body, 'accessToken');
      await prepareSending(app, bearer(token));
      expect(storage.files.size).toBe(1);

      const wrong = await request(app)
        .delete('/v1/auth/me')
        .set(bearer(token))
        .send({ password: 'wrong-password' });
      expect(wrong.status).toBe(400);
      expect(errCode(wrong)).toBe('INVALID_CREDENTIALS');

      const res = await request(app)
        .delete('/v1/auth/me')
        .set(bearer(token))
        .send({ password: TEST_PASSWORD });
      expect(res.status).toBe(204);
      expect(await User.countDocuments()).toBe(0);
      expect(await Designation.countDocuments()).toBe(0);
      expect(await Template.countDocuments()).toBe(0);
      expect(await Send.countDocuments()).toBe(0);
      expect(await Session.countDocuments()).toBe(0);
      expect(storage.files.size).toBe(0);

      // The old access token no longer works.
      expect((await request(app).get('/v1/auth/me').set(bearer(token))).status).toBe(401);
    });
  });

  describe('forgot / reset password', () => {
    const codeFrom = (relay: FakeRelay): string => {
      const body = relay.sent.at(-1)?.body ?? '';
      const match = /\b(\d{6})\b/.exec(body);
      if (!match?.[1]) throw new Error('no code in mail');
      return match[1];
    };
    const forgot = (app: Express, email = 'asha@example.com') =>
      request(app).post('/v1/auth/forgot-password').send({ email });
    const reset = (app: Express, code: string, newPassword = NEW_PASSWORD) =>
      request(app)
        .post('/v1/auth/reset-password')
        .send({ email: 'asha@example.com', code, newPassword });

    async function setup() {
      const relay = new FakeRelay();
      const app = buildApp({ env: envWith(), relay });
      const reg = await register(app);
      return {
        app,
        relay,
        accessToken: str(reg.body, 'accessToken'),
        refreshToken: str(reg.body, 'refreshToken'),
      };
    }

    it('mails a 6-digit code without an attachment; the code sets a new password', async () => {
      const { app, relay, accessToken, refreshToken } = await setup();
      const res = await forgot(app, 'ASHA@example.com');
      expect(res.status).toBe(202);
      await new Promise((r) => setTimeout(r, 10)); // the mail is sent in the background
      expect(relay.sent).toHaveLength(1);
      expect(relay.sent[0]?.to).toBe('asha@example.com');
      expect(relay.sent[0]?.attachmentUrl).toBeUndefined();
      const code = codeFrom(relay);
      // Only a hash is stored.
      expect(JSON.stringify(await User.findOne())).not.toContain(code);

      expect((await reset(app, code)).status).toBe(204);

      // Every old token is dead; the new password works; the code is single-use.
      expect((await request(app).get('/v1/auth/me').set(bearer(accessToken))).status).toBe(401);
      const refresh = await request(app).post('/v1/auth/refresh').send({ refreshToken });
      expect(refresh.status).toBe(401);
      expect(errCode(refresh)).toBe('INVALID_REFRESH_TOKEN');
      const login = await request(app)
        .post('/v1/auth/login')
        .send({ email: 'asha@example.com', password: NEW_PASSWORD, deviceName: device });
      expect(login.status).toBe(200);
      expect(errCode(await reset(app, code, 'Yet#Another-2027'))).toBe('INVALID_RESET_CODE');
    });

    it('answers the same for an unknown email and sends nothing', async () => {
      const { app, relay } = await setup();
      const res = await forgot(app, 'nobody@example.com');
      expect(res.status).toBe(202);
      expect(res.body).toEqual({ ok: true });
      await new Promise((r) => setTimeout(r, 10));
      expect(relay.sent).toHaveLength(0);
    });

    it('burns the code after 5 wrong tries', async () => {
      const { app, relay } = await setup();
      await forgot(app);
      await new Promise((r) => setTimeout(r, 10));
      const code = codeFrom(relay);
      const wrong = code === '000000' ? '111111' : '000000';
      for (let i = 0; i < 5; i++) {
        expect(errCode(await reset(app, wrong))).toBe('INVALID_RESET_CODE');
      }
      expect(errCode(await reset(app, code))).toBe('INVALID_RESET_CODE');
    });

    it('rejects an expired code and a weak new password (without using up the code)', async () => {
      const { app, relay } = await setup();
      await forgot(app);
      await new Promise((r) => setTimeout(r, 10));
      const code = codeFrom(relay);
      expect(errCode(await reset(app, code, 'qwerty123'))).toBe('WEAK_PASSWORD');
      expect((await reset(app, code)).status).toBe(204);

      await User.updateOne(
        {},
        {
          $set: {
            passwordReset: {
              codeHash: 'x',
              attempts: 0,
              requestedAt: new Date(Date.now() - RESET_CODE_TTL_MS - RESET_RESEND_COOLDOWN_MS),
              expiresAt: new Date(Date.now() - 1000),
            },
          },
        },
      );
      expect(errCode(await reset(app, code, 'Yet#Another-2027'))).toBe('INVALID_RESET_CODE');
    });

    it('does not mail a second code within a minute', async () => {
      const { app, relay } = await setup();
      await forgot(app);
      await forgot(app);
      await new Promise((r) => setTimeout(r, 10));
      expect(relay.sent).toHaveLength(1);
    });

    it('says RESET_UNAVAILABLE when the server has no relay of its own', async () => {
      const app = buildApp({
        env: envWith({ APPS_SCRIPT_URL: undefined, APPS_SCRIPT_SECRET: undefined }),
      });
      const res = await forgot(app);
      expect(res.status).toBe(503);
      expect(errCode(res)).toBe('RESET_UNAVAILABLE');
    });

    it('validates the code format', async () => {
      const { app } = await setup();
      const res = await reset(app, '12ab');
      expect(errCode(res)).toBe('VALIDATION_ERROR');
    });
  });

  describe('full token lifecycle', () => {
    it('register → me → refresh rotates → reuse kills the family → login → logout', async () => {
      const app = buildApp({ env: envWith() });
      const reg = await register(app);
      const access1 = str(reg.body, 'accessToken');
      const refresh1 = str(reg.body, 'refreshToken');
      expect((await request(app).get('/v1/auth/me').set(bearer(access1))).status).toBe(200);

      // Rotation: a new pair, and the new access token works.
      const r2 = await request(app).post('/v1/auth/refresh').send({ refreshToken: refresh1 });
      expect(r2.status).toBe(200);
      const access2 = str(r2.body, 'accessToken');
      const refresh2 = str(r2.body, 'refreshToken');
      expect(refresh2).not.toBe(refresh1);
      expect((await request(app).get('/v1/auth/me').set(bearer(access2))).status).toBe(200);

      // Replaying the old refresh token = theft signal: the whole family is revoked.
      const replay = await request(app).post('/v1/auth/refresh').send({ refreshToken: refresh1 });
      expect(errCode(replay)).toBe('TOKEN_REUSED');
      const afterReplay = await request(app)
        .post('/v1/auth/refresh')
        .send({ refreshToken: refresh2 });
      expect(afterReplay.status).toBe(401);

      // Sign in again on a second device, then sign out there.
      const login = await request(app)
        .post('/v1/auth/login')
        .send({ email: 'asha@example.com', password: TEST_PASSWORD, deviceName: 'iPad' });
      const access3 = str(login.body, 'accessToken');
      const refresh3 = str(login.body, 'refreshToken');
      const out = await request(app)
        .post('/v1/auth/logout')
        .set(bearer(access3))
        .send({ refreshToken: refresh3 });
      expect(out.status).toBe(204);
      const afterLogout = await request(app)
        .post('/v1/auth/refresh')
        .send({ refreshToken: refresh3 });
      expect(afterLogout.status).toBe(401);
      // A signed-out token is just ended, not a theft signal.
      expect(errCode(afterLogout)).toBe('INVALID_REFRESH_TOKEN');
    });

    it('logout-all ends every access token immediately', async () => {
      const app = buildApp({ env: envWith() });
      const access = str((await register(app)).body, 'accessToken');
      expect((await request(app).post('/v1/auth/logout-all').set(bearer(access))).status).toBe(204);
      expect((await request(app).get('/v1/auth/me').set(bearer(access))).status).toBe(401);
    });
  });
});
