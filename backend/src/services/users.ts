import type { Types } from 'mongoose';
import { User } from '../models/User.js';
import { Session } from '../models/Session.js';
import { assertPasswordPolicy, hashPassword } from './password.js';

/** Revokes every session of the user and invalidates all access tokens. */
export async function logoutAll(userId: Types.ObjectId): Promise<void> {
  await Session.updateMany(
    { userId, revokedAt: null },
    { $set: { revokedAt: new Date(), revokedReason: 'logout' } },
  );
  await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
}

/** Sets a new password (policy-checked), clears any lock and signs out everywhere. */
export async function setPassword(userId: Types.ObjectId, newPassword: string): Promise<void> {
  assertPasswordPolicy(newPassword);
  const passwordHash = await hashPassword(newPassword);
  await User.updateOne(
    { _id: userId },
    { $set: { passwordHash, failedLoginCount: 0, lockUntil: null } },
  );
  await logoutAll(userId);
}
