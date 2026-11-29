import { Router } from 'express';
import { z } from 'zod';
import { User } from '../models/User.js';
import { LoginEvent, type LoginReason } from '../models/LoginEvent.js';
import { hashPassword, verifyPassword } from '../services/password.js';
import {
  createSession,
  revokeSessionByToken,
  rotateRefreshToken,
  signAccessToken,
} from '../services/tokens.js';
import { logoutAll, setPassword } from '../services/users.js';
import { clientIp, currentUser, requireAuth } from '../middleware/auth.js';
import { parseOrThrow } from '../middleware/validate.js';
import type { RateLimits } from '../middleware/rateLimits.js';
import { AppError } from '../utils/errors.js';
import type { Types } from 'mongoose';

export const MAX_FAILED_LOGINS = 5;
export const LOCK_DURATION_MS = 15 * 60 * 1000;

const loginSchema = z.object({
  email: z.email().max(254),
  password: z.string().min(1).max(200),
  deviceName: z.string().trim().min(1).max(100),
});
const refreshSchema = z.object({ refreshToken: z.string().min(10).max(200) });
const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(200),
  newPassword: z.string().max(200),
});

// A real argon2id hash, used to keep timing similar when the email is unknown.
let dummyHash: Promise<string> | undefined;

const invalidCredentials = (attemptsLeft?: number): AppError =>
  new AppError(
    401,
    'INVALID_CREDENTIALS',
    'Email or password is incorrect.',
    attemptsLeft === undefined ? undefined : { attemptsLeft },
  );

const accountLocked = (lockUntil: Date): AppError =>
  new AppError(423, 'ACCOUNT_LOCKED', 'Too many wrong passwords. Sign-in is locked for a while.', {
    lockUntil: lockUntil.toISOString(),
  });

export function authRouter(jwtSecret: string, limits: RateLimits): Router {
  const router = Router();
  const auth = requireAuth(jwtSecret);

  router.post('/login', limits.login, async (req, res) => {
    const body = parseOrThrow(loginSchema, req.body);
    const email = body.email.trim().toLowerCase();
    const now = new Date();
    const record = (userId: Types.ObjectId | null, success: boolean, reason: LoginReason) =>
      LoginEvent.create({
        userId,
        email,
        success,
        reason,
        deviceName: body.deviceName,
        ip: clientIp(req),
        at: now,
      });

    const user = await User.findOne({ email });
    if (!user) {
      dummyHash ??= hashPassword('dummy-password-for-timing');
      await verifyPassword(await dummyHash, body.password);
      await record(null, false, 'unknown_user');
      throw invalidCredentials();
    }

    if (user.lockUntil && user.lockUntil.getTime() > now.getTime()) {
      await record(user._id, false, 'locked');
      throw accountLocked(user.lockUntil);
    }

    const ok = await verifyPassword(user.passwordHash, body.password);
    if (!ok) {
      // An expired lock starts a fresh count.
      const base = user.lockUntil ? 0 : user.failedLoginCount;
      const failed = base + 1;
      await record(user._id, false, 'bad_password');
      if (failed >= MAX_FAILED_LOGINS) {
        const lockUntil = new Date(now.getTime() + LOCK_DURATION_MS);
        await User.updateOne({ _id: user._id }, { $set: { failedLoginCount: 0, lockUntil } });
        throw accountLocked(lockUntil);
      }
      await User.updateOne(
        { _id: user._id },
        { $set: { failedLoginCount: failed, lockUntil: null } },
      );
      throw invalidCredentials(MAX_FAILED_LOGINS - failed);
    }

    await User.updateOne({ _id: user._id }, { $set: { failedLoginCount: 0, lockUntil: null } });
    await record(user._id, true, 'ok');
    const { refreshToken } = await createSession(user._id, body.deviceName);
    res.json({
      accessToken: signAccessToken(jwtSecret, user.id, user.tokenVersion),
      refreshToken,
      user: { email: user.email },
    });
  });

  // Refresh is covered by the global limit only; the strict limit is for password sign-in.
  router.post('/refresh', async (req, res) => {
    const body = parseOrThrow(refreshSchema, req.body);
    const { refreshToken, session } = await rotateRefreshToken(body.refreshToken);
    const user = await User.findById(session.userId);
    if (!user) throw new AppError(401, 'UNAUTHORIZED', 'Please sign in again.');
    res.json({
      accessToken: signAccessToken(jwtSecret, user.id, user.tokenVersion),
      refreshToken,
    });
  });

  router.post('/logout', auth, async (req, res) => {
    const body = parseOrThrow(refreshSchema, req.body);
    await revokeSessionByToken(currentUser(res)._id, body.refreshToken);
    res.status(204).end();
  });

  router.post('/logout-all', auth, async (_req, res) => {
    await logoutAll(currentUser(res)._id);
    res.status(204).end();
  });

  router.post('/change-password', auth, async (req, res) => {
    const body = parseOrThrow(changePasswordSchema, req.body);
    const user = currentUser(res);
    if (!(await verifyPassword(user.passwordHash, body.currentPassword))) {
      throw new AppError(400, 'INVALID_CREDENTIALS', 'Current password is incorrect.');
    }
    await setPassword(user._id, body.newPassword);
    res.status(204).end();
  });

  return router;
}
