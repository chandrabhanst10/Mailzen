/**
 * What a recruiter receives must look hand-written and sent from the user's own Gmail:
 * their name, their exact subject/body (only {{company}} filled in), their resume file
 * name — and no trace of this app.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { MailWorker } from '../src/worker/mailWorker.js';
import { getEnv } from '../src/config/env.js';
import { clearTestDb, startTestDb, stopTestDb } from './helpers/db.js';
import { errCode, str } from './helpers/http.js';
import { buildApp, seedAndLogin, TEST_NAME } from './helpers/app.js';
import { FAKE_RELAY_SECRET, FakeRelay, FakeStorage } from './helpers/fakes.js';
import { makePdf } from './helpers/pdf.js';
import { SCRIPT_URL } from './helpers/sending.js';

const APP_TRACES = /mailzen|job[\s_-]?mailer|automated|sent (with|via|using)|\{\{|\}\}/i;

describe('outgoing application emails look personally sent', () => {
  beforeAll(startTestDb);
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  async function setup(subject: string, body: string, fileName = 'Asha_Verma_Resume.pdf') {
    const relay = new FakeRelay();
    const storage = new FakeStorage();
    const app = buildApp({ relay, storage });
    const { accessToken } = await seedAndLogin(app);
    const auth = { Authorization: `Bearer ${accessToken}` };
    await request(app)
      .put('/v1/mail-connection')
      .set(auth)
      .send({ scriptUrl: SCRIPT_URL, secret: FAKE_RELAY_SECRET });
    const designationId = str(
      (await request(app).post('/v1/designations').set(auth).send({ name: 'Backend Developer' }))
        .body,
      'id',
    );
    const created = await request(app)
      .post('/v1/templates')
      .set(auth)
      .field('designationId', designationId)
      .field('subject', subject)
      .field('body', body)
      .attach('resume', await makePdf(), { filename: fileName, contentType: 'application/pdf' });
    const worker = new MailWorker({ relay, storage, encryptionKey: getEnv().ENCRYPTION_KEY });
    return { app, auth, relay, worker, designationId, created };
  }

  it('sends exactly the user’s words, name and file — nothing added', async () => {
    const subject = 'Application for Backend Developer at {{company}}';
    const body = 'Dear {{ Company }} team,\n\nPlease find my resume attached.\n\nRegards,\nAsha';
    const { app, auth, relay, worker, designationId } = await setup(subject, body);
    const res = await request(app).post('/v1/sends').set(auth).send({
      hrEmail: 'hr@acme.com',
      company: 'Acme',
      designationId,
      clientRequestId: randomUUID(),
    });
    expect(res.status).toBe(202);
    await worker.tick(new Date());

    expect(relay.sent).toHaveLength(1);
    const mail = relay.sent[0];
    expect(mail?.to).toBe('hr@acme.com');
    expect(mail?.senderName).toBe(TEST_NAME);
    expect(mail?.subject).toBe('Application for Backend Developer at Acme');
    expect(mail?.body).toBe('Dear Acme team,\n\nPlease find my resume attached.\n\nRegards,\nAsha');
    expect(mail?.attachmentName).toBe('Asha_Verma_Resume.pdf');
    // Everything the recruiter can see (the attachment URL is only fetched by the relay).
    const visible = [mail?.senderName, mail?.subject, mail?.body, mail?.attachmentName].join('\n');
    expect(visible).not.toMatch(APP_TRACES);
  });

  it('the From name follows the profile name', async () => {
    const { app, auth, relay, worker, designationId } = await setup('Hi {{company}}', 'Hello');
    await request(app).patch('/v1/auth/me').set(auth).send({ name: 'Asha V. Verma' });
    await request(app).post('/v1/sends').set(auth).send({
      hrEmail: 'hr@acme.com',
      company: 'Acme',
      designationId,
      clientRequestId: randomUUID(),
    });
    await worker.tick(new Date());
    expect(relay.sent[0]?.senderName).toBe('Asha V. Verma');
  });

  it('refuses to save a template with any placeholder except {{company}}', async () => {
    const { created } = await setup('Application at {{company}}', 'Dear {{hr_name}},\nHello');
    expect(created.status).toBe(400);
    expect(errCode(created)).toBe('VALIDATION_ERROR');
  });

  it('never sends when a {{...}} would be left in the mail', async () => {
    const { app, auth, relay, worker, designationId } = await setup(
      'Application at {{company}}',
      'Hello',
    );
    // A template saved before this check existed.
    const { Template } = await import('../src/models/Template.js');
    await Template.updateMany({}, { $set: { body: 'Dear {{hr_name}},\nHello' } });
    const preview = await request(app)
      .post('/v1/sends/preview')
      .set(auth)
      .send({ hrEmail: 'hr@acme.com', company: 'Acme', designationId });
    expect(errCode(preview)).toBe('UNFILLED_PLACEHOLDER');
    const send = await request(app).post('/v1/sends').set(auth).send({
      hrEmail: 'hr@acme.com',
      company: 'Acme',
      designationId,
      clientRequestId: randomUUID(),
    });
    expect(errCode(send)).toBe('UNFILLED_PLACEHOLDER');
    await worker.tick(new Date());
    expect(relay.sent).toHaveLength(0);
  });
});
