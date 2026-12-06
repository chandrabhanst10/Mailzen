import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { clearTestDb, startTestDb, stopTestDb } from './helpers/db.js';
import { at, errCode, str } from './helpers/http.js';
import { buildApp, seedAndLogin } from './helpers/app.js';
import { FakeStorage, FAKE_RELAY_SECRET } from './helpers/fakes.js';
import { SCRIPT_URL } from './helpers/sending.js';
import { makeJavaScriptPdf, makePdf } from './helpers/pdf.js';
import { Send } from '../src/models/Send.js';

describe('default resume (Settings)', () => {
  beforeAll(startTestDb);
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  async function setup() {
    const storage = new FakeStorage();
    const app = buildApp({ storage });
    const { accessToken } = await seedAndLogin(app);
    const auth = { Authorization: `Bearer ${accessToken}` };
    return { app, auth, storage };
  }

  const put = async (
    app: ReturnType<typeof buildApp>,
    auth: Record<string, string>,
    name: string,
    body?: Buffer,
  ) =>
    request(app)
      .put('/v1/resume')
      .set(auth)
      .attach('resume', body ?? (await makePdf(name)), {
        filename: name,
        contentType: 'application/pdf',
      });

  it('starts empty, uploads, replaces (old file deleted) and removes', async () => {
    const { app, auth, storage } = await setup();
    expect(at((await request(app).get('/v1/resume').set(auth)).body, 'resume')).toBeNull();

    const first = await put(app, auth, 'Chandrabhan_Resume.pdf');
    expect(first.status).toBe(200);
    expect(at(first.body, 'resume.fileName')).toBe('Chandrabhan_Resume.pdf');
    expect(storage.files.size).toBe(1);

    const second = await put(app, auth, 'New.pdf');
    expect(at(second.body, 'resume.fileName')).toBe('New.pdf');
    expect(storage.files.size).toBe(1);
    expect(storage.deleted).toHaveLength(1);

    const got = await request(app).get('/v1/resume').set(auth);
    expect(at(got.body, 'resume.fileName')).toBe('New.pdf');

    expect((await request(app).delete('/v1/resume').set(auth)).status).toBe(204);
    expect(storage.files.size).toBe(0);
    expect(at((await request(app).get('/v1/resume').set(auth)).body, 'resume')).toBeNull();
  });

  it('refuses a missing, unsafe or oversized file and requires login', async () => {
    const { app, auth, storage } = await setup();
    expect(errCode(await request(app).put('/v1/resume').set(auth))).toBe('RESUME_REQUIRED');
    expect(errCode(await put(app, auth, 'x.pdf', await makeJavaScriptPdf()))).toBe(
      'RESUME_INVALID',
    );
    const big = await put(app, auth, 'big.pdf', Buffer.alloc(5 * 1024 * 1024 + 1, 1));
    expect(errCode(big)).toBe('RESUME_INVALID');
    expect(storage.files.size).toBe(0);
    expect((await request(app).get('/v1/resume')).status).toBe(401);
  });

  it('is attached to a send when the template has no resume of its own', async () => {
    const { app, auth } = await setup();
    await request(app)
      .put('/v1/mail-connection')
      .set(auth)
      .send({ scriptUrl: SCRIPT_URL, secret: FAKE_RELAY_SECRET });
    const designationId = str(
      (await request(app).post('/v1/designations').set(auth).send({ name: 'Backend Developer' }))
        .body,
      'id',
    );
    const t = await request(app)
      .post('/v1/templates')
      .set(auth)
      .field('designationId', designationId)
      .field('subject', 'Application at {{company}}')
      .field('body', 'Dear {{company}} team');
    expect(t.status).toBe(201);
    expect(at(t.body, 'resume')).toBeNull();

    const draft = () =>
      request(app)
        .post('/v1/sends/preview')
        .set(auth)
        .send({ hrEmail: 'hr@acme.com', company: 'Acme', designationId });
    expect(errCode(await draft())).toBe('NO_RESUME');

    await put(app, auth, 'Default_Resume.pdf');
    const ok = await draft();
    expect(ok.status).toBe(200);
    expect(at(ok.body, 'resume.fileName')).toBe('Default_Resume.pdf');

    const sent = await request(app).post('/v1/sends').set(auth).send({
      hrEmail: 'hr@acme.com',
      company: 'Acme',
      designationId,
      clientRequestId: '11111111-1111-4111-8111-111111111111',
    });
    expect(sent.status).toBe(202);
    const row = await Send.findOne({});
    expect(row?.resumeFileName).toBe('Default_Resume.pdf');
  });

  it('deletes the default resume file with the account', async () => {
    const { app, auth, storage } = await setup();
    await put(app, auth, 'Gone.pdf');
    expect(storage.files.size).toBe(1);
    const res = await request(app)
      .delete('/v1/auth/me')
      .set(auth)
      .send({ password: 'vX9#mailer-unique' });
    expect([200, 204]).toContain(res.status);
    expect(storage.files.size).toBe(0);
  });
});
