import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { User } from '../src/models/User.js';
import { createSingleUser, SeedError } from '../src/services/users.js';
import { hashPassword, isCommonPassword, verifyPassword } from '../src/services/password.js';
import { clearTestDb, startTestDb, stopTestDb } from './helpers/db.js';

describe('password service', () => {
  it('hashes with argon2id and verifies', async () => {
    const hash = await hashPassword('correct horse battery');
    expect(hash.startsWith('$argon2id$')).toBe(true);
    expect(await verifyPassword(hash, 'correct horse battery')).toBe(true);
    expect(await verifyPassword(hash, 'wrong')).toBe(false);
    expect(await verifyPassword('not-a-hash', 'x')).toBe(false);
  });

  it('detects common passwords case-insensitively', () => {
    expect(isCommonPassword('password')).toBe(true);
    expect(isCommonPassword('QWERTY')).toBe(true);
    expect(isCommonPassword('vX9#mailer-unique-2026')).toBe(false);
  });
});

describe('createSingleUser (seed)', () => {
  beforeAll(startTestDb);
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  it('creates the user with a lowercase email and hashed password', async () => {
    const user = await createSingleUser('Test User', 'Me@Example.com', 'vX9#mailer-unique');
    expect(user.email).toBe('me@example.com');
    expect(user.passwordHash).not.toContain('vX9');
    expect(user.tokenVersion).toBe(0);
    expect(user.mailConnection).toBeNull();
  });

  it('refuses when a user already exists', async () => {
    await createSingleUser('Test User', 'me@example.com', 'vX9#mailer-unique');
    await expect(
      createSingleUser('Test User', 'other@example.com', 'vX9#mailer-unique'),
    ).rejects.toBeInstanceOf(SeedError);
    expect(await User.countDocuments()).toBe(1);
  });

  it('rejects a short or common password', async () => {
    await expect(createSingleUser('Test User', 'me@example.com', 'short')).rejects.toThrow(
      /at least 8/,
    );
    await expect(createSingleUser('Test User', 'me@example.com', 'password1')).rejects.toThrow(
      /too common/,
    );
  });
});
