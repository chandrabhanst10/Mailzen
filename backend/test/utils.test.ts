import { describe, expect, it } from 'vitest';
import { leftoverPlaceholders, renderCompany, unknownPlaceholders } from '../src/utils/render.js';
import { startOfDayIn } from '../src/utils/time.js';
import { escapeRegex } from '../src/utils/escapeRegex.js';

describe('renderCompany', () => {
  it('replaces every token, in any case and with optional spaces', () => {
    expect(renderCompany('Hi {{company}}, {{company}} rocks', 'Acme')).toBe('Hi Acme, Acme rocks');
    expect(renderCompany('{{Company}} {{ company }}', 'Acme')).toBe('Acme Acme');
    expect(renderCompany('no token', 'Acme')).toBe('no token');
    expect(renderCompany('{{company}}', '$& $1')).toBe('$& $1');
  });
});

describe('placeholders (nothing template-like may reach a recruiter)', () => {
  it('finds placeholders other than {{company}}', () => {
    expect(unknownPlaceholders('Dear {{ Company }}, I am {{name}} {{name}}')).toEqual(['{{name}}']);
    expect(unknownPlaceholders('Dear {{company}} team')).toEqual([]);
  });
  it('finds anything left after rendering', () => {
    expect(leftoverPlaceholders(renderCompany('Hi {{company}} {{role}}', 'Acme'))).toEqual([
      '{{role}}',
    ]);
    expect(leftoverPlaceholders(renderCompany('Hi {{ COMPANY }}', 'Acme'))).toEqual([]);
  });
});

describe('startOfDayIn (IST)', () => {
  const tz = 'Asia/Kolkata';
  it('IST midnight is 18:30 UTC of the previous day', () => {
    expect(startOfDayIn(tz, new Date('2026-11-29T10:00:00Z')).toISOString()).toBe(
      '2026-11-28T18:30:00.000Z',
    );
  });
  it('handles the boundary just before and after IST midnight', () => {
    // 18:29:59 UTC = 23:59:59 IST on the 28th.
    expect(startOfDayIn(tz, new Date('2026-11-28T18:29:59Z')).toISOString()).toBe(
      '2026-11-27T18:30:00.000Z',
    );
    // 18:30:00 UTC = 00:00:00 IST on the 29th.
    expect(startOfDayIn(tz, new Date('2026-11-28T18:30:00Z')).toISOString()).toBe(
      '2026-11-28T18:30:00.000Z',
    );
  });
  it('works for UTC too', () => {
    expect(startOfDayIn('UTC', new Date('2026-11-29T23:59:59Z')).toISOString()).toBe(
      '2026-11-29T00:00:00.000Z',
    );
  });
});

describe('escapeRegex', () => {
  it('makes metacharacters literal', () => {
    const input = 'a.b*c+(d)?[e]{f}|g^h$i\\j/k-l';
    const re = new RegExp(escapeRegex(input));
    expect(re.test(input)).toBe(true);
    expect(re.test('aXb*c+(d)?[e]{f}|g^h$i\\j/k-l')).toBe(false);
    expect(new RegExp(`^${escapeRegex('.*')}$`).test('anything')).toBe(false);
  });
});
