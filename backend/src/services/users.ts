import { User, type UserDoc } from '../models/User.js';
import { assertPasswordPolicy, hashPassword } from './password.js';

export class SeedError extends Error {}

/** Creates the single user. Refuses if any user already exists. */
export async function createSingleUser(email: string, password: string): Promise<UserDoc> {
  const existing = await User.countDocuments({});
  if (existing > 0) {
    throw new SeedError('A user already exists. Refusing to create another one.');
  }
  assertPasswordPolicy(password);
  return User.create({
    email: email.trim().toLowerCase(),
    passwordHash: await hashPassword(password),
  });
}
