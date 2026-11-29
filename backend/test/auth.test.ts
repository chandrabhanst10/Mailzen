import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { User } from '../src/models/User.js';
import { Session } from '../src/models/Session.js';
import { LoginEvent } from '../src/models/LoginEvent.js';
import { getEnv } from '../src/config/env.js';
import { signAccessToken, hashToken } from '../src/services/tokens.js';
import { createSingleUser } from '../src/services/users.js';
import { clearTestDb, startTestDb, stopTestDb } from './helpers/db.js';
import { at, errCode, str } from './helpers/http.js';
import { buildApp, seedAndLogin, TEST_EMAIL, TEST_NAME, TEST_PASSWORD } from './helpers/app.js';

const device = 'Test iPhone · Expo Go';

describe('auth', () => {
  beforeAll(startTestDb);
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  const login = (app: ReturnType<typeof buildApp>, password: string, email = TEST_EMAIL) =>
    request(app).post('/v1/auth/login').send({ email, password, deviceName: device });

  it('logs in, returns tokens and writes a success LoginEvent', async () => {
    const app = buildApp();
    await createSingleUser(TEST_NAME, TEST_EMAIL, TEST_PASSWORD);
    const res = await login(app, TEST_PASSWORD, 'ME@example.com');
    expect(res.status).toBe(200);
    expect(at(res.body, 'user.email')).toBe(TEST_EMAIL);
    expect(str(res.body, 'refreshToken')).toHaveLength(64);
    const events = await LoginEvent.find();
    expect(events).toHaveLength(1);
    expect(events[0]?.success).toBe(true);
    expect(events[0]?.reason).toBe('ok');
    expect(await Session.countDocuments()).toBe(1);
  });

  it('rejects bad input with VALIDATION_ERROR', async () => {
    const res = await request(buildApp()).post('/v1/auth/login').send({ email: 'x' });
    expect(res.status).toBe(400);
    expect(errCode(res)).toBe('VALIDATION_ERROR');
  });

  it('returns INVALID_CREDENTIALS for an unknown user and logs it', async () => {
    const res = await login(buildApp(), 'whatever-pass', 'nobody@example.com');
    expect(res.status).toBe(401);
    expect(errCode(res)).toBe('INVALID_CREDENTIALS');
    expect((await LoginEvent.findOne())?.reason).toBe('unknown_user');
  });

  it('counts down attempts and locks after 5 failures for 15 minutes', async () => {
    const app = buildApp();
    await createSingleUser(TEST_NAME, TEST_EMAIL, TEST_PASSWORD);
    for (let i = 1; i <= 4; i++) {
      const res = await login(app, 'wrong-password');
      expect(errCode(res)).toBe('INVALID_CREDENTIALS');
      expect(at(res.body, 'error.attemptsLeft')).toBe(5 - i);
    }
    const fifth = await login(app, 'wrong-password');
    expect(fifth.status).toBe(423);
    expect(errCode(fifth)).toBe('ACCOUNT_LOCKED');
    const lockUntil = new Date(str(fifth.body, 'error.lockUntil')).getTime();
    expect(lockUntil - Date.now()).toBeGreaterThan(14 * 60 * 1000);

    // Even the correct password is refused while locked.
    const locked = await login(app, TEST_PASSWORD);
    expect(errCode(locked)).toBe('ACCOUNT_LOCKED');
    expect(await LoginEvent.countDocuments({ reason: 'locked' })).toBe(1);
    expect(await LoginEvent.countDocuments({ reason: 'bad_password' })).toBe(5);
  });

  it('allows login after the lock expires and resets the count', async () => {
    const app = buildApp();
    await createSingleUser(TEST_NAME, TEST_EMAIL, TEST_PASSWORD);
    await User.updateOne({}, { $set: { lockUntil: new Date(Date.now() - 1000) } });
    const wrong = await login(app, 'wrong-password');
    expect(at(wrong.body, 'error.attemptsLeft')).toBe(4);
    const ok = await login(app, TEST_PASSWORD);
    expect(ok.status).toBe(200);
    const user = await User.findOne();
    expect(user?.failedLoginCount).toBe(0);
    expect(user?.lockUntil).toBeNull();
  });

  it('rotates refresh tokens and detects reuse', async () => {
    const app = buildApp();
    const { refreshToken } = await seedAndLogin(app);
    const first = await request(app).post('/v1/auth/refresh').send({ refreshToken });
    expect(first.status).toBe(200);
    const rotated = str(first.body, 'refreshToken');
    expect(rotated).not.toBe(refreshToken);

    const old = await Session.findOne({ refreshTokenHash: hashToken(refreshToken) });
    const fresh = await Session.findOne({ refreshTokenHash: hashToken(rotated) });
    expect(old?.revokedAt).not.toBeNull();
    expect(fresh?.familyId).toBe(old?.familyId);

    // Reusing the old (revoked) token kills the whole family.
    const reuse = await request(app).post('/v1/auth/refresh').send({ refreshToken });
    expect(reuse.status).toBe(401);
    expect(errCode(reuse)).toBe('TOKEN_REUSED');
    const afterReuse = await request(app).post('/v1/auth/refresh').send({ refreshToken: rotated });
    expect(errCode(afterReuse)).toBe('TOKEN_REUSED');
  });

  it('does not count refreshes against the sign-in rate limit', async () => {
    const app = buildApp();
    let { refreshToken } = await seedAndLogin(app);
    for (let i = 0; i < 12; i++) {
      const res = await request(app).post('/v1/auth/refresh').send({ refreshToken });
      expect(res.status).toBe(200);
      refreshToken = str(res.body, 'refreshToken');
    }
    const login = await request(app)
      .post('/v1/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD, deviceName: device });
    expect(login.status).toBe(200);
  });

  it('limits sign-in attempts to 10 per 15 minutes per IP', async () => {
    const app = buildApp();
    await createSingleUser(TEST_NAME, TEST_EMAIL, TEST_PASSWORD);
    for (let i = 0; i < 10; i++) {
      await request(app)
        .post('/v1/auth/login')
        .send({ email: 'nobody@example.com', password: 'x', deviceName: device });
    }
    const res = await login(app, TEST_PASSWORD);
    expect(res.status).toBe(429);
    expect(errCode(res)).toBe('RATE_LIMITED');
  });

  it('rejects an unknown or expired refresh token', async () => {
    const app = buildApp();
    const { refreshToken } = await seedAndLogin(app);
    const unknown = await request(app)
      .post('/v1/auth/refresh')
      .send({ refreshToken: 'x'.repeat(64) });
    expect(errCode(unknown)).toBe('INVALID_REFRESH_TOKEN');
    await Session.updateMany({}, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    const expired = await request(app).post('/v1/auth/refresh').send({ refreshToken });
    expect(errCode(expired)).toBe('INVALID_REFRESH_TOKEN');
  });

  it('requires a valid bearer token', async () => {
    const app = buildApp();
    const none = await request(app).get('/v1/security/login-history');
    expect(errCode(none)).toBe('UNAUTHORIZED');
    const garbage = await request(app)
      .get('/v1/security/login-history')
      .set('Authorization', 'Bearer abc.def.ghi');
    expect(errCode(garbage)).toBe('UNAUTHORIZED');
  });

  it('logout revokes only this session', async () => {
    const app = buildApp();
    const { accessToken, refreshToken } = await seedAndLogin(app);
    const res = await request(app)
      .post('/v1/auth/logout')
      .set('Authorization', `Bearer ${accessToken}`)
      .send({ refreshToken });
    expect(res.status).toBe(204);
    const again = await request(app).post('/v1/auth/refresh').send({ refreshToken });
    expect(again.status).toBe(401);
  });

  it('logout-all revokes every session and old access tokens', async () => {
    const app = buildApp();
    const a = await seedAndLogin(app);
    const b = await request(app)
      .post('/v1/auth/login')
      .send({ email: TEST_EMAIL, password: TEST_PASSWORD, deviceName: 'iPad' });
    const res = await request(app)
      .post('/v1/auth/logout-all')
      .set('Authorization', `Bearer ${a.accessToken}`);
    expect(res.status).toBe(204);
    expect(await Session.countDocuments({ revokedAt: null })).toBe(0);
    expect((await User.findOne())?.tokenVersion).toBe(1);
    const stale = await request(app)
      .get('/v1/security/login-history')
      .set('Authorization', `Bearer ${str(b.body, 'accessToken')}`);
    expect(errCode(stale)).toBe('UNAUTHORIZED');
  });

  it('reports TOKEN_EXPIRED for an expired access token', async () => {
    const app = buildApp();
    const { userId } = await seedAndLogin(app);
    const jwtLib = await import('jsonwebtoken');
    const expired = jwtLib.default.sign({ tv: 0 }, getEnv().JWT_ACCESS_SECRET, {
      algorithm: 'HS256',
      subject: userId,
      expiresIn: -10,
    });
    const res = await request(app)
      .get('/v1/security/login-history')
      .set('Authorization', `Bearer ${expired}`);
    expect(errCode(res)).toBe('TOKEN_EXPIRED');
    const valid = signAccessToken(getEnv().JWT_ACCESS_SECRET, userId, 0);
    const ok = await request(app)
      .get('/v1/security/login-history')
      .set('Authorization', `Bearer ${valid}`);
    expect(ok.status).toBe(200);
  });

  it('change-password checks the current one, blocks weak ones and signs out everywhere', async () => {
    const app = buildApp();
    const { accessToken, refreshToken } = await seedAndLogin(app);
    const auth = { Authorization: `Bearer ${accessToken}` };
    const wrong = await request(app)
      .post('/v1/auth/change-password')
      .set(auth)
      .send({ currentPassword: 'nope-nope', newPassword: 'aNewStrong#Pass1' });
    expect(errCode(wrong)).toBe('INVALID_CREDENTIALS');
    const weak = await request(app)
      .post('/v1/auth/change-password')
      .set(auth)
      .send({ currentPassword: TEST_PASSWORD, newPassword: 'qwerty123' });
    expect(errCode(weak)).toBe('WEAK_PASSWORD');
    const short = await request(app)
      .post('/v1/auth/change-password')
      .set(auth)
      .send({ currentPassword: TEST_PASSWORD, newPassword: 'aB1#' });
    expect(errCode(short)).toBe('WEAK_PASSWORD');
    const ok = await request(app)
      .post('/v1/auth/change-password')
      .set(auth)
      .send({ currentPassword: TEST_PASSWORD, newPassword: 'aNewStrong#Pass1' });
    expect(ok.status).toBe(204);
    expect((await request(app).post('/v1/auth/refresh').send({ refreshToken })).status).toBe(401);
    const relogin = await request(app)
      .post('/v1/auth/login')
      .send({ email: TEST_EMAIL, password: 'aNewStrong#Pass1', deviceName: device });
    expect(relogin.status).toBe(200);
  });
});

describe('login history', () => {
  beforeAll(startTestDb);
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  it('returns newest first, 20 per page, with a cursor', async () => {
    const app = buildApp();
    const { accessToken, userId } = await seedAndLogin(app);
    const base = Date.now();
    await LoginEvent.insertMany(
      Array.from({ length: 25 }, (_, i) => ({
        userId,
        email: TEST_EMAIL,
        success: i % 2 === 0,
        reason: i % 2 === 0 ? 'ok' : 'bad_password',
        deviceName: device,
        ip: '1.2.3.4',
        at: new Date(base - (i + 1) * 60_000),
      })),
    );
    const auth = { Authorization: `Bearer ${accessToken}` };
    const p1 = await request(app).get('/v1/security/login-history').set(auth);
    expect(p1.status).toBe(200);
    const items1 = at(p1.body, 'items') as unknown[];
    expect(items1).toHaveLength(20);
    const cursor = str(p1.body, 'nextCursor');
    const p2 = await request(app).get('/v1/security/login-history').query({ cursor }).set(auth);
    const items2 = at(p2.body, 'items') as unknown[];
    expect(items2).toHaveLength(6); // 25 inserted + 1 real login
    expect(at(p2.body, 'nextCursor')).toBeNull();
    const times = [...items1, ...items2].map((i) => new Date(str(i, 'at')).getTime());
    expect([...times].sort((x, y) => y - x)).toEqual(times);
    expect(new Set([...items1, ...items2].map((i) => str(i, 'id'))).size).toBe(26);

    const bad = await request(app)
      .get('/v1/security/login-history')
      .query({ cursor: 'garbage' })
      .set(auth);
    expect(errCode(bad)).toBe('VALIDATION_ERROR');
  });
});
