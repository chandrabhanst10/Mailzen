import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { decrypt, encrypt } from '../src/services/crypto.js';

const key = randomBytes(32).toString('base64');

describe('AES-256-GCM', () => {
  it('round-trips and uses a fresh IV each time', () => {
    const a = encrypt('https://script.google.com/macros/s/abc/exec', key);
    const b = encrypt('https://script.google.com/macros/s/abc/exec', key);
    expect(a).not.toBe(b);
    expect(a.startsWith('v1:')).toBe(true);
    expect(a).not.toContain('script.google.com');
    expect(decrypt(a, key)).toBe('https://script.google.com/macros/s/abc/exec');
    expect(Buffer.from(a.split(':')[1] ?? '', 'base64')).toHaveLength(12);
  });

  it('detects tampering and wrong keys', () => {
    const value = encrypt('secret value', key);
    const parts = value.split(':');
    const ct = Buffer.from(parts[3] ?? '', 'base64');
    ct[0] = (ct[0] ?? 0) ^ 1;
    const tampered = [parts[0], parts[1], parts[2], ct.toString('base64')].join(':');
    expect(() => decrypt(tampered, key)).toThrow();
    expect(() => decrypt(value, randomBytes(32).toString('base64'))).toThrow();
    expect(() => decrypt('garbage', key)).toThrow(/unknown format/);
    expect(() => encrypt('x', Buffer.alloc(16).toString('base64'))).toThrow(/32 bytes/);
  });
});
