import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { Types } from 'mongoose';
import { Send } from '../src/models/Send.js';
import { MailWorker, STUCK_AFTER_MS } from '../src/worker/mailWorker.js';
import { getEnv } from '../src/config/env.js';
import { clearTestDb, startTestDb, stopTestDb } from './helpers/db.js';
import { at, errCode, str } from './helpers/http.js';
import { buildApp, seedAndLogin } from './helpers/app.js';
import { FAKE_SENDER, FakeRelay, FakeStorage } from './helpers/fakes.js';
import { prepareSending } from './helpers/sending.js';

describe('preview, send, worker, quota', () => {
  beforeAll(startTestDb);
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  async function setup(connect = true) {
    const relay = new FakeRelay();
    const storage = new FakeStorage();
    const app = buildApp({ relay, storage });
    const { accessToken } = await seedAndLogin(app);
    const auth = { Authorization: `Bearer ${accessToken}` };
    const ids = await prepareSending(app, auth, { connect });
    const worker = new MailWorker({
      relay,
      storage,
      encryptionKey: getEnv().ENCRYPTION_KEY,
      senderName: 'Test Sender',
    });
    return { app, auth, relay, storage, worker, ...ids };
  }

  const draft = (designationId: string, hrEmail = 'HR@Acme.com') => ({
    hrEmail,
    company: 'Acme',
    designationId,
  });

  it('previews with {{company}} rendered and no duplicate', async () => {
    const { app, auth, designationId } = await setup();
    const res = await request(app).post('/v1/sends/preview').set(auth).send(draft(designationId));
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      to: 'hr@acme.com',
      from: FAKE_SENDER,
      subject: 'Application at Acme',
      body: 'Dear Acme team,\nPlease find my resume attached.',
      resume: { fileName: 'Resume_FullStack.pdf', bytes: expect.any(Number) as unknown },
      duplicate: null,
    });
  });

  it('reports the latest previous send to the same address', async () => {
    const { app, auth, designationId } = await setup();
    await request(app)
      .post('/v1/sends')
      .set(auth)
      .send({ ...draft(designationId), clientRequestId: randomUUID() });
    const res = await request(app)
      .post('/v1/sends/preview')
      .set(auth)
      .send(draft(designationId, 'hr@acme.com'));
    expect(at(res.body, 'duplicate.company')).toBe('Acme');
    expect(at(res.body, 'duplicate.designationName')).toBe('Full Stack Developer');
    expect(typeof at(res.body, 'duplicate.queuedAt')).toBe('string');
  });

  it('needs a mail connection and a template', async () => {
    const { app, auth, designationId } = await setup(false);
    const preview = await request(app)
      .post('/v1/sends/preview')
      .set(auth)
      .send(draft(designationId));
    expect(errCode(preview)).toBe('MAIL_NOT_CONNECTED');
    const send = await request(app)
      .post('/v1/sends')
      .set(auth)
      .send({ ...draft(designationId), clientRequestId: randomUUID() });
    expect(errCode(send)).toBe('MAIL_NOT_CONNECTED');
  });

  it('returns NO_TEMPLATE for a designation without a template', async () => {
    const { app, auth } = await setup();
    const bare = str(
      (await request(app).post('/v1/designations').set(auth).send({ name: 'No Template' })).body,
      'id',
    );
    const res = await request(app).post('/v1/sends/preview').set(auth).send(draft(bare));
    expect(errCode(res)).toBe('NO_TEMPLATE');
    const missing = await request(app)
      .post('/v1/sends/preview')
      .set(auth)
      .send(draft(new Types.ObjectId().toHexString()));
    expect(errCode(missing)).toBe('DESIGNATION_NOT_FOUND');
  });

  it('validates the send body', async () => {
    const { app, auth, designationId } = await setup();
    for (const body of [
      { ...draft(designationId), clientRequestId: 'not-a-uuid' },
      { ...draft(designationId, 'bad-email'), clientRequestId: randomUUID() },
      { ...draft(designationId), company: '  ', clientRequestId: randomUUID() },
    ]) {
      expect(errCode(await request(app).post('/v1/sends').set(auth).send(body))).toBe(
        'VALIDATION_ERROR',
      );
    }
  });

  it('is idempotent on clientRequestId', async () => {
    const { app, auth, designationId, worker, relay } = await setup();
    const body = { ...draft(designationId), clientRequestId: randomUUID() };
    const first = await request(app).post('/v1/sends').set(auth).send(body);
    expect(first.status).toBe(202);
    expect(first.body).toEqual({ id: expect.any(String) as unknown, status: 'queued' });
    const second = await request(app).post('/v1/sends').set(auth).send(body);
    expect(second.status).toBe(200);
    expect(at(second.body, 'id')).toBe(at(first.body, 'id'));
    expect(await Send.countDocuments()).toBe(1);
    await worker.tick();
    await worker.tick();
    expect(relay.sent).toHaveLength(1);
  });

  it('worker sends with a signed attachment URL and snapshots the content', async () => {
    const { app, auth, designationId, worker, relay } = await setup();
    const res = await request(app)
      .post('/v1/sends')
      .set(auth)
      .send({ ...draft(designationId), clientRequestId: randomUUID() });
    await request(app)
      .patch(`/v1/designations/${designationId}`)
      .set(auth)
      .send({ name: 'Renamed Later' });
    await worker.tick();
    const send = await Send.findById(str(res.body, 'id'));
    expect(send?.status).toBe('sent');
    expect(send?.sentAt).toBeInstanceOf(Date);
    expect(send?.designationName).toBe('Full Stack Developer');
    expect(relay.sent[0]).toMatchObject({
      to: 'hr@acme.com',
      subject: 'Application at Acme',
      attachmentName: 'Resume_FullStack.pdf',
      senderName: 'Test Sender',
    });
    expect(relay.sent[0]?.attachmentUrl).toContain('ttl=600');
  });

  it('retries with backoff, then fails after 3 attempts', async () => {
    const { app, auth, designationId, worker, relay } = await setup();
    relay.sendFailures = ['RELAY_TIMEOUT', 'RELAY_TIMEOUT', 'ATTACHMENT_FETCH_FAILED'];
    const res = await request(app)
      .post('/v1/sends')
      .set(auth)
      .send({ ...draft(designationId), clientRequestId: randomUUID() });
    const id = str(res.body, 'id');
    const t0 = new Date();

    await worker.tick(t0);
    let send = await Send.findById(id);
    expect(send?.status).toBe('queued');
    expect(send?.attempts).toBe(1);
    expect(send?.lastError).toBe('RELAY_TIMEOUT');
    expect((send?.nextAttemptAt.getTime() ?? 0) - t0.getTime()).toBe(30_000);

    // Not due yet: nothing happens.
    expect(await worker.tick(new Date(t0.getTime() + 10_000))).toBeNull();

    const t1 = new Date(t0.getTime() + 30_000);
    await worker.tick(t1);
    send = await Send.findById(id);
    expect(send?.attempts).toBe(2);
    expect((send?.nextAttemptAt.getTime() ?? 0) - t1.getTime()).toBe(120_000);

    await worker.tick(new Date(t1.getTime() + 120_000));
    send = await Send.findById(id);
    expect(send?.status).toBe('failed');
    expect(send?.attempts).toBe(3);
    expect(send?.lastError).toBe('ATTACHMENT_FETCH_FAILED');
    expect(relay.sent).toHaveLength(0);
  });

  it('a retry that succeeds marks the send as sent', async () => {
    const { app, auth, designationId, worker, relay } = await setup();
    relay.sendFailures = ['RELAY_UNREACHABLE'];
    const res = await request(app)
      .post('/v1/sends')
      .set(auth)
      .send({ ...draft(designationId), clientRequestId: randomUUID() });
    const t0 = new Date();
    await worker.tick(t0);
    expect((await Send.findById(str(res.body, 'id')))?.lastError).toBe('UNKNOWN');
    await worker.tick(new Date(t0.getTime() + 30_000));
    const send = await Send.findById(str(res.body, 'id'));
    expect(send?.status).toBe('sent');
    expect(send?.lastError).toBeNull();
  });

  it('fails without retry when Google quota is 0', async () => {
    const { app, auth, designationId, worker, relay } = await setup();
    const res = await request(app)
      .post('/v1/sends')
      .set(auth)
      .send({ ...draft(designationId), clientRequestId: randomUUID() });
    relay.remaining = 0;
    await worker.tick();
    const send = await Send.findById(str(res.body, 'id'));
    expect(send?.status).toBe('failed');
    expect(send?.lastError).toBe('QUOTA_EXCEEDED');
    expect(send?.attempts).toBe(1);
  });

  it('fails permanently when the mail connection was removed', async () => {
    const { app, auth, designationId, worker } = await setup();
    const res = await request(app)
      .post('/v1/sends')
      .set(auth)
      .send({ ...draft(designationId), clientRequestId: randomUUID() });
    await request(app).delete('/v1/mail-connection').set(auth);
    await worker.tick();
    const send = await Send.findById(str(res.body, 'id'));
    expect(send?.status).toBe('failed');
    expect(send?.lastError).toBe('MAIL_NOT_CONNECTED');
  });

  it('re-queues jobs stuck in processing for more than 5 minutes', async () => {
    const { app, auth, designationId, worker, relay } = await setup();
    const res = await request(app)
      .post('/v1/sends')
      .set(auth)
      .send({ ...draft(designationId), clientRequestId: randomUUID() });
    const now = new Date();
    await Send.updateOne(
      { _id: str(res.body, 'id') },
      { $set: { status: 'processing', lockedAt: new Date(now.getTime() - STUCK_AFTER_MS - 1) } },
    );
    await worker.tick(now);
    expect((await Send.findById(str(res.body, 'id')))?.status).toBe('sent');
    expect(relay.sent).toHaveLength(1);
  });

  it('enforces the daily limit (local count and Google quota)', async () => {
    const { app, auth, designationId, relay } = await setup();
    const doc = await Send.findOne();
    expect(doc).toBeNull();
    const userSend = {
      ...draft(designationId),
      clientRequestId: randomUUID(),
    };
    await request(app).post('/v1/sends').set(auth).send(userSend);
    const base = await Send.findOne().lean();
    if (!base) throw new Error('no send');
    await Send.insertMany(
      Array.from({ length: 99 }, () => ({
        ...base,
        _id: new Types.ObjectId(),
        clientRequestId: randomUUID(),
      })),
    );
    const quota = await request(app).get('/v1/mail/quota').set(auth);
    expect(quota.body).toEqual({ remaining: 0, limit: 100 });
    const blocked = await request(app)
      .post('/v1/sends')
      .set(auth)
      .send({ ...draft(designationId), clientRequestId: randomUUID() });
    expect(blocked.status).toBe(429);
    expect(errCode(blocked)).toBe('DAILY_LIMIT_REACHED');

    // Failed sends do not use quota; Google's lower quota wins.
    await Send.updateMany({}, { $set: { status: 'failed' } });
    relay.remaining = 7;
    expect((await request(app).get('/v1/mail/quota').set(auth)).body).toEqual({
      remaining: 7,
      limit: 100,
    });
    relay.unreachable = true;
    expect(at((await request(app).get('/v1/mail/quota').set(auth)).body, 'remaining')).toBe(100);
  });

  it('sends a test mail to my own address with "Test Company"', async () => {
    const { app, auth, templateId, worker, relay } = await setup();
    const res = await request(app).post(`/v1/templates/${templateId}/test`).set(auth);
    expect(res.status).toBe(202);
    const send = await Send.findById(str(res.body, 'sendId'));
    expect(send?.hrEmail).toBe(FAKE_SENDER);
    expect(send?.company).toBe('Test Company');
    expect(send?.subject).toBe('Application at Test Company');
    await worker.tick();
    expect(relay.sent[0]?.to).toBe(FAKE_SENDER);
    expect(at((await request(app).get('/v1/mail/quota').set(auth)).body, 'remaining')).toBe(99);
    const missing = await request(app)
      .post(`/v1/templates/${new Types.ObjectId().toHexString()}/test`)
      .set(auth);
    expect(errCode(missing)).toBe('TEMPLATE_NOT_FOUND');
  });
});
