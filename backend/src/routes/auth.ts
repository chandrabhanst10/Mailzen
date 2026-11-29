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
import {
  deleteAccount,
  registerUser,
  requestPasswordReset,
  resetPassword,
  toPublicUser,
} from '../services/account.js';
import type { Env } from '../config/env.js';
import type { MailRelay } from '../services/mailRelay.js';
import type { ResumeStorage } from '../services/storage.js';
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
const nameField = z
  .string()
  .trim()
  .min(1, { error: 'Enter your name.' })
  .max(80, { error: 'Name must be at most 80 characters.' });
const registerSchema = z.object({
  name: nameField,
  email: z.email().max(254),
  password: z.string().max(200),
  deviceName: z.string().trim().min(1).max(100),
});
const updateMeSchema = z.object({ name: nameField });
const deleteMeSchema = z.object({ password: z.string().min(1).max(200) });
const forgotSchema = z.object({ email: z.email().max(254) });
const resetSchema = z.object({
  email: z.email().max(254),
  code: z.string().regex(/^\d{6}$/, { error: 'The code has 6 digits.' }),
  newPassword: z.string().max(200),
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

export interface AuthRouterDeps {
  env: Env;
  relay: MailRelay;
  storage: ResumeStorage;
  limits: RateLimits;
}

export function authRouter(deps: AuthRouterDeps): Router {
  const { env, relay, storage, limits } = deps;
  const jwtSecret = env.JWT_ACCESS_SECRET;
  const router = Router();
  const auth = requireAuth(jwtSecret);
  const systemRelay =
    env.APPS_SCRIPT_URL && env.APPS_SCRIPT_SECRET
      ? { url: env.APPS_SCRIPT_URL, secret: env.APPS_SCRIPT_SECRET }
      : null;

  router.post('/register', limits.register, async (req, res) => {
    if (!env.ALLOW_REGISTRATION) {
      throw new AppError(403, 'REGISTRATION_CLOSED', 'New accounts cannot be created right now.');
    }
    const body = parseOrThrow(registerSchema, req.body);
    const user = await registerUser(body.name, body.email, body.password);
    await LoginEvent.create({
      userId: user._id,
      email: user.email,
      success: true,
      reason: 'ok',
      deviceName: body.deviceName,
      ip: clientIp(req),
      at: new Date(),
    });
    const { refreshToken } = await createSession(user._id, body.deviceName);
    res.status(201).json({
      accessToken: signAccessToken(jwtSecret, user.id, user.tokenVersion),
      refreshToken,
      user: toPublicUser(user),
    });
  });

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
      user: toPublicUser(user),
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

  router.get('/me', auth, (_req, res) => {
    res.json({ user: toPublicUser(currentUser(res)) });
  });

  router.patch('/me', auth, async (req, res) => {
    const body = parseOrThrow(updateMeSchema, req.body);
    const user = currentUser(res);
    user.name = body.name;
    await user.save();
    res.json({ user: toPublicUser(user) });
  });

  // Deleting the account needs the password again, so a stolen unlocked phone is not enough.
  router.delete('/me', auth, async (req, res) => {
    const body = parseOrThrow(deleteMeSchema, req.body);
    const user = currentUser(res);
    if (!(await verifyPassword(user.passwordHash, body.password))) {
      throw new AppError(400, 'INVALID_CREDENTIALS', 'Password is incorrect.');
    }
    await deleteAccount(user._id, storage);
    res.status(204).end();
  });

  router.post('/forgot-password', limits.forgotPassword, async (req, res) => {
    const body = parseOrThrow(forgotSchema, req.body);
    await requestPasswordReset(body.email, {
      relay,
      systemRelay,
      senderName: env.SENDER_NAME,
    });
    res.status(202).json({ ok: true });
  });

  router.post('/reset-password', limits.resetPassword, async (req, res) => {
    const body = parseOrThrow(resetSchema, req.body);
    await resetPassword(body.email, body.code, body.newPassword);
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
