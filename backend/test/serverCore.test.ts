import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Writable } from 'node:stream';
import { pino } from 'pino';
import { createApp } from '../src/app.js';
import { getEnv } from '../src/config/env.js';
import { redactPaths } from '../src/logger.js';
import { startTestDb, stopTestDb } from './helpers/db.js';
import { disconnectDb } from '../src/db/connect.js';
import { errCode } from './helpers/http.js';
import { FakeRelay, FakeStorage } from './helpers/fakes.js';

describe('server core', () => {
  const app = createApp({ env: getEnv(), storage: new FakeStorage(), relay: new FakeRelay() });

  beforeAll(startTestDb);
  afterAll(stopTestDb);

  it('GET /health returns ok when Mongo is reachable', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });

  it('sets helmet security headers and hides x-powered-by', async () => {
    const res = await request(app).get('/health');
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('returns the standard error shape for unknown routes', async () => {
    const res = await request(app).get('/v1/nope');
    expect(res.status).toBe(404);
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });

  it('returns BAD_JSON for malformed JSON', async () => {
    const res = await request(app)
      .post('/v1/nope')
      .set('Content-Type', 'application/json')
      .send('{"a":');
    expect(res.status).toBe(400);
    expect(errCode(res)).toBe('BAD_JSON');
  });

  it('rejects JSON bodies larger than 20 kb', async () => {
    const res = await request(app)
      .post('/v1/nope')
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ x: 'a'.repeat(21 * 1024) }));
    expect(res.status).toBe(413);
    expect(errCode(res)).toBe('PAYLOAD_TOO_LARGE');
  });

  it('GET /health returns 503 when Mongo is down', async () => {
    await disconnectDb();
    const res = await request(app).get('/health');
    expect(res.status).toBe(503);
    expect(errCode(res)).toBe('SERVICE_UNAVAILABLE');
  });
});

describe('logger redaction', () => {
  it('redacts secrets at the top level and nested', () => {
    const lines: string[] = [];
    const sink = new Writable({
      write(chunk: Buffer, _enc, cb) {
        lines.push(chunk.toString());
        cb();
      },
    });
    const log = pino({ redact: { paths: redactPaths, censor: '[REDACTED]' } }, sink);
    log.info({
      password: 'p1',
      body: { refreshToken: 'r1', secret: 's1', scriptUrl: 'u1', newPassword: 'n1' },
      req: { headers: { authorization: 'Bearer abc' } },
    });
    const out = lines.join('');
    for (const value of ['p1', 'r1', 's1', 'u1', 'n1', 'Bearer abc']) {
      expect(out).not.toContain(value);
    }
    expect(out).toContain('[REDACTED]');
  });
});
