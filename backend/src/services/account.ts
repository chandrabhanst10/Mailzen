import { createHash, randomInt, timingSafeEqual } from 'node:crypto';
import type { Types } from 'mongoose';
import { User, type UserDoc } from '../models/User.js';
import { Session } from '../models/Session.js';
import { LoginEvent } from '../models/LoginEvent.js';
import { Designation } from '../models/Designation.js';
import { Template } from '../models/Template.js';
import { Send } from '../models/Send.js';
import { logger } from '../logger.js';
import { AppError } from '../utils/errors.js';
import { isDuplicateKeyError } from '../utils/mongo.js';
import { assertPasswordPolicy, hashPassword } from './password.js';
import { setPassword } from './users.js';
import type { MailRelay, RelayConfig } from './mailRelay.js';
import type { ResumeStorage } from './storage.js';

export const RESET_CODE_TTL_MS = 15 * 60 * 1000;
export const RESET_MAX_ATTEMPTS = 5;
/** A new code is not mailed again within this window, so the inbox cannot be flooded. */
export const RESET_RESEND_COOLDOWN_MS = 60 * 1000;

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

export function toPublicUser(user: UserDoc): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt.toISOString(),
  };
}

/** Creates a new account (sign-up). Throws EMAIL_TAKEN if the email is in use. */
export async function registerUser(
  name: string,
  rawEmail: string,
  password: string,
): Promise<UserDoc> {
  const email = rawEmail.trim().toLowerCase();
  assertPasswordPolicy(password);
  if (await User.exists({ email })) throw emailTaken();
  try {
    return await User.create({
      name: name.trim(),
      email,
      passwordHash: await hashPassword(password),
    });
  } catch (err: unknown) {
    // Two sign-ups racing for the same email.
    if (isDuplicateKeyError(err)) throw emailTaken();
    throw err;
  }
}

const emailTaken = () =>
  new AppError(409, 'EMAIL_TAKEN', 'An account with this email already exists. Sign in instead.');

/** Deletes the account and everything it owns, including stored resume files. */
export async function deleteAccount(userId: Types.ObjectId, storage: ResumeStorage): Promise<void> {
  const [templates, owner] = await Promise.all([
    Template.find({ userId }, { resume: 1 }),
    User.findById(userId, { resume: 1 }),
  ]);
  const publicIds = [...templates.map((t) => t.resume?.publicId), owner?.resume?.publicId];
  for (const publicId of publicIds) {
    if (!publicId) continue;
    try {
      await storage.delete(publicId);
    } catch (err: unknown) {
      // The account is still deleted; an orphaned private file is harmless and logged.
      logger.warn({ err, publicId }, 'could not delete resume file');
    }
  }
  await Promise.all([
    Send.deleteMany({ userId }),
    Template.deleteMany({ userId }),
    Designation.deleteMany({ userId }),
    Session.deleteMany({ userId }),
    LoginEvent.deleteMany({ userId }),
  ]);
  await User.deleteOne({ _id: userId });
}

// ---------- forgot / reset password ----------

export interface ResetMailer {
  relay: MailRelay;
  /** The server's own relay (APPS_SCRIPT_URL / APPS_SCRIPT_SECRET); null when not set up. */
  systemRelay: RelayConfig | null;
}

/** Display name for account emails to the user themself (never used for job applications). */
const ACCOUNT_MAIL_NAME = 'Mailzen';

function hashCode(userId: string, code: string): string {
  return createHash('sha256').update(`${userId}:${code}`).digest('hex');
}

function sameHash(a: string, b: string): boolean {
  const ab = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

const resetUnavailable = () =>
  new AppError(
    503,
    'RESET_UNAVAILABLE',
    'Password reset by email is not set up on this server yet.',
  );

/**
 * Starts a password reset. The answer is the same whether or not the email has an
 * account, and the mail is sent in the background, so the response does not reveal
 * which emails are registered.
 */
export async function requestPasswordReset(
  rawEmail: string,
  mailer: ResetMailer,
  now = new Date(),
): Promise<{ sent: Promise<void> }> {
  const { systemRelay } = mailer;
  if (!systemRelay) throw resetUnavailable();
  const email = rawEmail.trim().toLowerCase();
  const user = await User.findOne({ email });
  if (!user) return { sent: Promise.resolve() };

  const last = user.passwordReset?.requestedAt;
  if (last && now.getTime() - last.getTime() < RESET_RESEND_COOLDOWN_MS) {
    return { sent: Promise.resolve() };
  }

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
  user.passwordReset = {
    codeHash: hashCode(user.id, code),
    expiresAt: new Date(now.getTime() + RESET_CODE_TTL_MS),
    attempts: 0,
    requestedAt: now,
  };
  await user.save();

  const sent = mailer.relay
    .send(systemRelay, {
      to: user.email,
      subject: 'Your Mailzen password reset code',
      body:
        `Your password reset code is ${code}\n\n` +
        'It expires in 15 minutes. Enter it in the Mailzen app to choose a new password.\n\n' +
        'If you did not ask for this, you can ignore this email. Your password has not changed.',
      senderName: ACCOUNT_MAIL_NAME,
    })
    .catch((err: unknown) => {
      logger.error({ err }, 'password reset mail failed');
    });
  return { sent };
}

// Same error for every failure, so it never reveals whether the email has an account.
const invalidCode = () =>
  new AppError(400, 'INVALID_RESET_CODE', 'This code is wrong or has expired. Ask for a new code.');

/** Checks the emailed code and sets the new password. Signs out every device. */
export async function resetPassword(
  rawEmail: string,
  code: string,
  newPassword: string,
  now = new Date(),
): Promise<void> {
  const email = rawEmail.trim().toLowerCase();
  const user = await User.findOne({ email });
  const reset = user?.passwordReset;
  if (!user || !reset || reset.expiresAt.getTime() <= now.getTime()) throw invalidCode();
  if (reset.attempts >= RESET_MAX_ATTEMPTS) throw invalidCode();

  if (!sameHash(reset.codeHash, hashCode(user.id, code))) {
    const attempts = reset.attempts + 1;
    if (attempts >= RESET_MAX_ATTEMPTS) {
      // Too many wrong codes: the code is burned and a new one must be requested.
      await User.updateOne({ _id: user._id }, { $set: { passwordReset: null } });
      throw invalidCode();
    }
    await User.updateOne({ _id: user._id }, { $set: { 'passwordReset.attempts': attempts } });
    throw invalidCode();
  }

  // Policy first, so a weak password does not use up the code.
  assertPasswordPolicy(newPassword);
  await setPassword(user._id, newPassword);
  await User.updateOne({ _id: user._id }, { $set: { passwordReset: null } });
}
