import { describe, expect, it } from 'vitest';
import { createHttpRelay, isValidScriptUrl, RelayError } from '../src/services/mailRelay.js';

const config = { url: 'https://script.google.com/macros/s/ABC/exec', secret: 's'.repeat(20) };

function fakeFetch(handler: (body: Record<string, unknown>) => Response | Promise<Response>) {
  const calls: Record<string, unknown>[] = [];
  const fn = (async (_url: string | URL | Request, init?: RequestInit) => {
    const raw = typeof init?.body === 'string' ? init.body : '{}';
    const body = JSON.parse(raw) as Record<string, unknown>;
    calls.push(body);
    return handler(body);
  }) as typeof fetch;
  return { fn, calls };
}

const json = (obj: unknown): Response =>
  new Response(JSON.stringify(obj), { headers: { 'Content-Type': 'application/json' } });

async function codeOf(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (err: unknown) {
    if (err instanceof RelayError) return err.code;
    throw err;
  }
  throw new Error('expected a RelayError');
}

describe('http relay client', () => {
  it('pings, reads quota and sends with the secret in the body', async () => {
    const { fn, calls } = fakeFetch((body) => {
      if (body.action === 'ping') return json({ ok: true, senderEmail: 'me@gmail.com' });
      if (body.action === 'quota') return json({ ok: true, remaining: 42 });
      return json({ ok: true });
    });
    const relay = createHttpRelay(fn);
    expect(await relay.ping(config)).toEqual({ senderEmail: 'me@gmail.com' });
    expect(await relay.quota(config)).toBe(42);
    await relay.send(config, {
      to: 'a@b.com',
      subject: 'S',
      body: 'B',
      attachmentUrl: 'https://x',
      attachmentName: 'r.pdf',
      senderName: 'Me',
    });
    expect(calls.map((c) => c.action)).toEqual(['ping', 'quota', 'send']);
    expect(calls.every((c) => c.secret === config.secret)).toBe(true);
    expect(calls[2]?.to).toBe('a@b.com');
  });

  it('maps relay error codes', async () => {
    for (const [code, expected] of [
      ['BAD_SECRET', 'RELAY_BAD_SECRET'],
      ['QUOTA_EXCEEDED', 'QUOTA_EXCEEDED'],
      ['ATTACHMENT_FETCH_FAILED', 'ATTACHMENT_FETCH_FAILED'],
      ['BAD_ACTION', 'UNKNOWN'],
    ] as const) {
      const relay = createHttpRelay(fakeFetch(() => json({ ok: false, code })).fn);
      expect(await codeOf(relay.ping(config))).toBe(expected);
    }
  });

  it('treats HTML, HTTP errors and network errors as unreachable', async () => {
    const html = createHttpRelay(
      fakeFetch(() => new Response('<html>Sign in</html>', { status: 200 })).fn,
    );
    expect(await codeOf(html.ping(config))).toBe('RELAY_UNREACHABLE');
    const http500 = createHttpRelay(fakeFetch(() => new Response('x', { status: 500 })).fn);
    expect(await codeOf(http500.ping(config))).toBe('RELAY_UNREACHABLE');
    const network = createHttpRelay(() => Promise.reject(new TypeError('fetch failed')));
    expect(await codeOf(network.ping(config))).toBe('RELAY_UNREACHABLE');
    const weird = createHttpRelay(fakeFetch(() => json({ ok: true })).fn);
    expect(await codeOf(weird.ping(config))).toBe('UNKNOWN');
    expect(await codeOf(weird.quota(config))).toBe('UNKNOWN');
  });

  it('times out', async () => {
    const slow = ((_u: string | URL | Request, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          reject(init.signal?.reason instanceof Error ? init.signal.reason : new Error('aborted'));
        });
      })) as typeof fetch;
    const relay = createHttpRelay(slow, 50);
    expect(await codeOf(relay.ping(config))).toBe('RELAY_TIMEOUT');
  });

  it('validates the script URL shape', () => {
    expect(isValidScriptUrl(config.url)).toBe(true);
    expect(isValidScriptUrl('https://script.google.com/macros/s/ABC/dev')).toBe(false);
    expect(isValidScriptUrl('https://evil.com/macros/s/ABC/exec')).toBe(false);
    expect(isValidScriptUrl('http://script.google.com/macros/s/ABC/exec')).toBe(false);
  });
});
