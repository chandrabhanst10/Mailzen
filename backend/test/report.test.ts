import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request, { type Response } from 'supertest';
import { randomUUID } from 'node:crypto';
import { Types } from 'mongoose';
import { Send, type SendAttrs } from '../src/models/Send.js';
import { clearTestDb, startTestDb, stopTestDb } from './helpers/db.js';
import { at, errCode, str } from './helpers/http.js';
import { buildApp, seedAndLogin } from './helpers/app.js';

describe('report and retry', () => {
  beforeAll(startTestDb);
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  async function setup() {
    const app = buildApp();
    const { accessToken, userId } = await seedAndLogin(app);
    return { app, userId, auth: { Authorization: `Bearer ${accessToken}` } };
  }

  function makeSend(userId: string, i: number, over: Partial<SendAttrs> = {}) {
    const queuedAt = new Date(Date.now() - i * 60_000);
    return {
      userId: new Types.ObjectId(userId),
      clientRequestId: randomUUID(),
      hrEmail: `hr${i}@company${i % 3}.com`,
      company: `Company ${i % 3}`,
      designationId: new Types.ObjectId(),
      designationName: i % 2 === 0 ? 'Full Stack' : 'Backend',
      templateId: new Types.ObjectId(),
      subject: 'S',
      body: 'B',
      resumePublicId: 'p',
      resumeFileName: 'r.pdf',
      status: 'sent' as const,
      attempts: 0,
      nextAttemptAt: queuedAt,
      lockedAt: null,
      lastError: null,
      queuedAt,
      sentAt: queuedAt,
      ...over,
    };
  }

  it('paginates newest first with a cursor and a summary', async () => {
    const { app, auth, userId } = await setup();
    await Send.insertMany(Array.from({ length: 45 }, (_, i) => makeSend(userId, i)));
    await Send.insertMany([
      makeSend(userId, 100, { status: 'failed', lastError: 'RELAY_TIMEOUT', sentAt: null }),
      makeSend(userId, 101, { status: 'queued', sentAt: null }),
      makeSend(userId, 102, {
        status: 'sent',
        sentAt: new Date(Date.now() - 3 * 24 * 3600_000),
        queuedAt: new Date(Date.now() - 3 * 24 * 3600_000),
      }),
    ]);

    const seen: string[] = [];
    let cursor: string | null = null;
    let pages = 0;
    do {
      const res: Response = await request(app)
        .get('/v1/sends')
        .query(cursor ? { limit: 30, cursor } : { limit: 30 })
        .set(auth);
      expect(res.status).toBe(200);
      const items = at(res.body, 'items') as unknown[];
      seen.push(...items.map((i) => str(i, 'id')));
      cursor = (at(res.body, 'nextCursor') as string | null) ?? null;
      pages += 1;
      if (pages === 1) {
        expect(items).toHaveLength(30);
        expect(at(res.body, 'summary')).toEqual({ total: 46, today: 45, failed: 1 });
      }
    } while (cursor);
    expect(pages).toBe(2);
    expect(seen).toHaveLength(48);
    expect(new Set(seen).size).toBe(48);

    expect(errCode(await request(app).get('/v1/sends').query({ limit: 31 }).set(auth))).toBe(
      'VALIDATION_ERROR',
    );
  });

  it('searches email, company and designation case-insensitively with escaped input', async () => {
    const { app, auth, userId } = await setup();
    await Send.insertMany([
      makeSend(userId, 1, { hrEmail: 'jobs@acme.io', company: 'Acme', designationName: 'QA' }),
      makeSend(userId, 2, { hrEmail: 'hr@globex.com', company: 'Globex', designationName: 'iOS' }),
      makeSend(userId, 3, { hrEmail: 'x@y.com', company: 'A.C.M.E (Labs)', designationName: 'QA' }),
    ]);
    const q = async (value: string) =>
      (
        (await request(app).get('/v1/sends').query({ q: value }).set(auth)).body as {
          items: { company: string }[];
        }
      ).items.map((i) => i.company);

    expect(await q('ACME')).toEqual(['Acme']);
    expect(await q('globex.com')).toEqual(['Globex']);
    expect(await q('ios')).toEqual(['Globex']);
    expect(await q('qa')).toEqual(['Acme', 'A.C.M.E (Labs)']);
    expect(await q('A.C.M.E (')).toEqual(['A.C.M.E (Labs)']);
    expect(await q('.*')).toEqual([]);
  });

  it('filters by one or more statuses', async () => {
    const { app, auth, userId } = await setup();
    await Send.insertMany([
      makeSend(userId, 1, { status: 'queued', sentAt: null }),
      makeSend(userId, 2, { status: 'processing', sentAt: null }),
      makeSend(userId, 3, { status: 'failed', sentAt: null }),
      makeSend(userId, 4),
    ]);
    const statuses = async (status: string) =>
      (
        (await request(app).get('/v1/sends').query({ status }).set(auth)).body as {
          items: { status: string }[];
        }
      ).items.map((i) => i.status);
    expect(await statuses('failed')).toEqual(['failed']);
    expect(await statuses('queued,processing')).toEqual(['queued', 'processing']);
    expect(errCode(await request(app).get('/v1/sends').query({ status: 'nope' }).set(auth))).toBe(
      'VALIDATION_ERROR',
    );
  });

  it('retries only failed sends', async () => {
    const { app, auth, userId } = await setup();
    const [failed, sent] = await Send.insertMany([
      makeSend(userId, 1, {
        status: 'failed',
        attempts: 3,
        lastError: 'RELAY_TIMEOUT',
        sentAt: null,
      }),
      makeSend(userId, 2),
    ]);
    const res = await request(app)
      .post(`/v1/sends/${String(failed?._id)}/retry`)
      .set(auth);
    expect(res.status).toBe(202);
    expect(at(res.body, 'status')).toBe('queued');
    const after = await Send.findById(failed?._id);
    expect(after?.attempts).toBe(0);
    expect(after?.lastError).toBeNull();

    const notFailed = await request(app)
      .post(`/v1/sends/${String(sent?._id)}/retry`)
      .set(auth);
    expect(errCode(notFailed)).toBe('SEND_NOT_FAILED');
    const missing = await request(app)
      .post(`/v1/sends/${new Types.ObjectId().toHexString()}/retry`)
      .set(auth);
    expect(errCode(missing)).toBe('SEND_NOT_FOUND');
  });
});
