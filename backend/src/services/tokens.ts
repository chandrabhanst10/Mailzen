import { createHash, randomBytes, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { Types } from 'mongoose';
import { Session, type SessionDoc } from '../models/Session.js';
import { AppError } from '../utils/errors.js';

export const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export interface AccessClaims {
  sub: string;
  tv: number;
}

export function signAccessToken(secret: string, userId: string, tokenVersion: number): string {
  return jwt.sign({ tv: tokenVersion }, secret, {
    algorithm: 'HS256',
    subject: userId,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
  });
}

export function verifyAccessToken(secret: string, token: string): AccessClaims {
  let decoded: unknown;
  try {
    decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
  } catch (err: unknown) {
    if (err instanceof jwt.TokenExpiredError) {
      throw new AppError(401, 'TOKEN_EXPIRED', 'Your session has expired. Please sign in again.');
    }
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid access token');
  }
  if (typeof decoded !== 'object' || decoded === null) {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid access token');
  }
  const claims = decoded as Record<string, unknown>;
  const { sub, tv } = claims;
  if (typeof sub !== 'string' || typeof tv !== 'number') {
    throw new AppError(401, 'UNAUTHORIZED', 'Invalid access token');
  }
  return { sub, tv };
}

export function generateRefreshToken(): string {
  return randomBytes(48).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export interface IssuedRefresh {
  refreshToken: string;
  session: SessionDoc;
}

export async function createSession(
  userId: Types.ObjectId,
  deviceName: string,
  familyId: string = randomUUID(),
): Promise<IssuedRefresh> {
  const refreshToken = generateRefreshToken();
  const now = new Date();
  const session = await Session.create({
    userId,
    deviceName,
    familyId,
    refreshTokenHash: hashToken(refreshToken),
    expiresAt: new Date(now.getTime() + REFRESH_TOKEN_TTL_MS),
    lastUsedAt: now,
    revokedAt: null,
  });
  return { refreshToken, session };
}

const invalidRefresh = (): AppError =>
  new AppError(401, 'INVALID_REFRESH_TOKEN', 'Your session has ended. Please sign in again.');

/**
 * Rotates a refresh token: revokes the presented one and issues a new one in the same family.
 * Presenting an already-revoked token revokes the whole family (reuse detection).
 */
export async function rotateRefreshToken(refreshToken: string): Promise<IssuedRefresh> {
  const now = new Date();
  const hash = hashToken(refreshToken);
  const existing = await Session.findOne({ refreshTokenHash: hash });
  if (!existing) throw invalidRefresh();

  const revokeFamily = async (): Promise<never> => {
    await Session.updateMany(
      { familyId: existing.familyId, revokedAt: null },
      { $set: { revokedAt: now, revokedReason: 'reuse' } },
    );
    throw new AppError(
      401,
      'TOKEN_REUSED',
      'This sign-in was used twice, so it has been ended for safety. Please sign in again.',
    );
  };

  if (existing.revokedAt !== null) {
    // Signed out, or ended by a password change / logout-all: not a replay.
    if (existing.revokedReason === 'logout') throw invalidRefresh();
    return revokeFamily();
  }
  if (existing.expiresAt.getTime() <= now.getTime()) throw invalidRefresh();

  // Atomic claim: only one request can revoke (and therefore rotate) this token.
  const claimed = await Session.findOneAndUpdate(
    { _id: existing._id, revokedAt: null },
    { $set: { revokedAt: now, revokedReason: 'rotated', lastUsedAt: now } },
    { returnDocument: 'after' },
  );
  if (!claimed) return revokeFamily();

  return createSession(existing.userId, existing.deviceName, existing.familyId);
}

export async function revokeSessionByToken(
  userId: Types.ObjectId,
  refreshToken: string,
): Promise<void> {
  await Session.updateOne(
    { userId, refreshTokenHash: hashToken(refreshToken), revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: 'logout' } },
  );
}
