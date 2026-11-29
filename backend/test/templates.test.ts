import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import { Template } from '../src/models/Template.js';
import { cleanFileName } from '../src/routes/templates.js';
import { clearTestDb, startTestDb, stopTestDb } from './helpers/db.js';
import { at, errCode, str } from './helpers/http.js';
import { buildApp, seedAndLogin } from './helpers/app.js';
import { FakeStorage } from './helpers/fakes.js';
import { makeJavaScriptPdf, makePdf } from './helpers/pdf.js';

describe('templates', () => {
  beforeAll(startTestDb);
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  async function setup() {
    const storage = new FakeStorage();
    const app = buildApp({ storage });
    const { accessToken } = await seedAndLogin(app);
    const auth = { Authorization: `Bearer ${accessToken}` };
    const mk = async (name: string) =>
      str((await request(app).post('/v1/designations').set(auth).send({ name })).body, 'id');
    return { app, auth, storage, mk };
  }

  it('creates a template with a safe resume, lists it and reads it', async () => {
    const { app, auth, storage, mk } = await setup();
    const designationId = await mk('Full Stack Developer');
    const pdf = await makePdf();
    const res = await request(app)
      .post('/v1/templates')
      .set(auth)
      .field('designationId', designationId)
      .field('subject', 'Application for {{company}}')
      .field('body', 'Hello {{company}} team')
      .attach('resume', pdf, { filename: 'Resume_FullStack.pdf', contentType: 'application/pdf' });
    expect(res.status).toBe(201);
    expect(at(res.body, 'resume')).toEqual({ fileName: 'Resume_FullStack.pdf', bytes: pdf.length });
    expect(storage.files.size).toBe(1);

    const list = await request(app).get('/v1/templates').set(auth);
    expect(list.body).toEqual([
      {
        id: str(res.body, 'id'),
        designationId,
        designationName: 'Full Stack Developer',
        subject: 'Application for {{company}}',
        resume: { fileName: 'Resume_FullStack.pdf', bytes: pdf.length },
      },
    ]);
    const one = await request(app)
      .get(`/v1/templates/${str(res.body, 'id')}`)
      .set(auth);
    expect(at(one.body, 'body')).toBe('Hello {{company}} team');
    expect(at(one.body, 'resume.publicId')).toBeUndefined();

    const designations = await request(app).get('/v1/designations').set(auth);
    expect(at(designations.body, '0.hasTemplate')).toBe(true);
  });

  it('enforces the create rules', async () => {
    const { app, auth, storage, mk } = await setup();
    const designationId = await mk('QA');
    const pdf = await makePdf();
    const post = () =>
      request(app)
        .post('/v1/templates')
        .set(auth)
        .field('designationId', designationId)
        .field('subject', 'S')
        .field('body', 'B');

    expect(errCode(await post())).toBe('RESUME_REQUIRED');
    const bad = await post().attach('resume', await makeJavaScriptPdf(), {
      filename: 'x.pdf',
      contentType: 'application/pdf',
    });
    expect(errCode(bad)).toBe('RESUME_INVALID');
    expect(storage.files.size).toBe(0); // nothing uploaded before the safety check

    const big = await post().attach('resume', Buffer.alloc(5 * 1024 * 1024 + 1, 1), {
      filename: 'big.pdf',
      contentType: 'application/pdf',
    });
    expect(errCode(big)).toBe('RESUME_INVALID');

    const missing = await request(app)
      .post('/v1/templates')
      .set(auth)
      .field('designationId', new Types.ObjectId().toHexString())
      .field('subject', 'S')
      .field('body', 'B')
      .attach('resume', pdf, { filename: 'r.pdf', contentType: 'application/pdf' });
    expect(errCode(missing)).toBe('DESIGNATION_NOT_FOUND');

    const ok = await post().attach('resume', pdf, {
      filename: 'r.pdf',
      contentType: 'application/pdf',
    });
    expect(ok.status).toBe(201);
    const dup = await post().attach('resume', pdf, {
      filename: 'r.pdf',
      contentType: 'application/pdf',
    });
    expect(errCode(dup)).toBe('TEMPLATE_EXISTS');

    const invalid = await request(app)
      .post('/v1/templates')
      .set(auth)
      .field('designationId', designationId)
      .field('subject', 'x'.repeat(201))
      .field('body', 'B');
    expect(errCode(invalid)).toBe('VALIDATION_ERROR');
  });

  it('replaces the resume and deletes the old file only after saving', async () => {
    const { app, auth, storage, mk } = await setup();
    const designationId = await mk('Backend');
    const created = await request(app)
      .post('/v1/templates')
      .set(auth)
      .field('designationId', designationId)
      .field('subject', 'S')
      .field('body', 'B')
      .attach('resume', await makePdf('v1'), {
        filename: 'v1.pdf',
        contentType: 'application/pdf',
      });
    const id = str(created.body, 'id');
    const oldPublicId = (await Template.findById(id))?.resume.publicId;

    const updated = await request(app)
      .patch(`/v1/templates/${id}`)
      .set(auth)
      .field('subject', 'New subject')
      .attach('resume', await makePdf('v2'), {
        filename: 'v2.pdf',
        contentType: 'application/pdf',
      });
    expect(updated.status).toBe(200);
    expect(at(updated.body, 'subject')).toBe('New subject');
    expect(at(updated.body, 'body')).toBe('B');
    expect(at(updated.body, 'resume.fileName')).toBe('v2.pdf');
    expect(storage.deleted).toEqual([oldPublicId]);
    expect(storage.files.size).toBe(1);

    // A rejected replacement keeps the current file.
    const bad = await request(app)
      .patch(`/v1/templates/${id}`)
      .set(auth)
      .attach('resume', await makeJavaScriptPdf(), {
        filename: 'bad.pdf',
        contentType: 'application/pdf',
      });
    expect(errCode(bad)).toBe('RESUME_INVALID');
    expect(storage.deleted).toHaveLength(1);
  });

  it('allows moving to a designation without a template only', async () => {
    const { app, auth, mk } = await setup();
    const a = await mk('Alpha');
    const b = await mk('Beta');
    const c = await mk('Gamma');
    const create = async (designationId: string) =>
      str(
        (
          await request(app)
            .post('/v1/templates')
            .set(auth)
            .field('designationId', designationId)
            .field('subject', 'S')
            .field('body', 'B')
            .attach('resume', await makePdf(), {
              filename: 'r.pdf',
              contentType: 'application/pdf',
            })
        ).body,
        'id',
      );
    const ta = await create(a);
    await create(b);
    const blocked = await request(app)
      .patch(`/v1/templates/${ta}`)
      .set(auth)
      .field('designationId', b);
    expect(errCode(blocked)).toBe('TEMPLATE_EXISTS');
    const moved = await request(app)
      .patch(`/v1/templates/${ta}`)
      .set(auth)
      .field('designationId', c);
    expect(moved.status).toBe(200);
    expect(at(moved.body, 'designationName')).toBe('Gamma');
    // Alpha has no template any more, so it can now be deleted.
    expect((await request(app).delete(`/v1/designations/${a}`).set(auth)).status).toBe(204);
    expect(errCode(await request(app).delete(`/v1/designations/${c}`).set(auth))).toBe(
      'DESIGNATION_HAS_TEMPLATE',
    );
  });

  it('deletes a template and its stored file', async () => {
    const { app, auth, storage, mk } = await setup();
    const designationId = await mk('Data');
    const created = await request(app)
      .post('/v1/templates')
      .set(auth)
      .field('designationId', designationId)
      .field('subject', 'S')
      .field('body', 'B')
      .attach('resume', await makePdf(), { filename: 'r.pdf', contentType: 'application/pdf' });
    const id = str(created.body, 'id');
    expect((await request(app).delete(`/v1/templates/${id}`).set(auth)).status).toBe(204);
    expect(storage.files.size).toBe(0);
    expect(storage.deleted).toHaveLength(1);
    expect(errCode(await request(app).delete(`/v1/templates/${id}`).set(auth))).toBe(
      'TEMPLATE_NOT_FOUND',
    );
    expect(errCode(await request(app).get(`/v1/templates/${id}`).set(auth))).toBe(
      'TEMPLATE_NOT_FOUND',
    );
    expect((await request(app).delete(`/v1/designations/${designationId}`).set(auth)).status).toBe(
      204,
    );
  });
});

describe('cleanFileName', () => {
  it('keeps a safe name ending in .pdf', () => {
    expect(cleanFileName('Resume.pdf')).toBe('Resume.pdf');
    expect(cleanFileName('../../etc/passwd')).toBe('passwd.pdf');
    expect(cleanFileName('')).toBe('Resume.pdf');
    expect(cleanFileName('a\u0001b.PDF')).toBe('ab.PDF');
    expect(cleanFileName('Résumé.pdf')).toBe('Résumé.pdf');
  });
});
