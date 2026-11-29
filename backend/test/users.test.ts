import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { User } from '../src/models/User.js';
import { registerUser } from '../src/services/account.js';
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

describe('registerUser (sign-up)', () => {
  beforeAll(startTestDb);
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  it('creates the account with its name, a lowercase email and a hashed password', async () => {
    const user = await registerUser('  Test User ', 'Me@Example.com', 'vX9#mailer-unique');
    expect(user.name).toBe('Test User');
    expect(user.email).toBe('me@example.com');
    expect(user.passwordHash).not.toContain('vX9');
    expect(user.tokenVersion).toBe(0);
    expect(user.mailConnection).toBeNull();
  });

  it('refuses an email that already has an account', async () => {
    await registerUser('Test User', 'me@example.com', 'vX9#mailer-unique');
    await expect(registerUser('Other', 'ME@example.com', 'vX9#mailer-unique')).rejects.toThrow(
      /already exists/,
    );
    expect(await User.countDocuments()).toBe(1);
  });

  it('rejects a short or common password', async () => {
    await expect(registerUser('Test User', 'me@example.com', 'short')).rejects.toThrow(
      /at least 8/,
    );
    await expect(registerUser('Test User', 'me@example.com', 'password1')).rejects.toThrow(
      /too common/,
    );
  });
});
