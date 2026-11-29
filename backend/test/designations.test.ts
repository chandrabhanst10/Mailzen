import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { Types } from 'mongoose';
import { Template } from '../src/models/Template.js';
import { clearTestDb, startTestDb, stopTestDb } from './helpers/db.js';
import { at, errCode, str } from './helpers/http.js';
import { buildApp, seedAndLogin } from './helpers/app.js';

describe('designations', () => {
  beforeAll(startTestDb);
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  async function setup() {
    const app = buildApp();
    const { accessToken, userId } = await seedAndLogin(app);
    const auth = { Authorization: `Bearer ${accessToken}` };
    return { app, auth, userId };
  }

  it('creates, lists sorted by name, renames and deletes', async () => {
    const { app, auth } = await setup();
    const b = await request(app)
      .post('/v1/designations')
      .set(auth)
      .send({ name: '  Backend Dev ' });
    expect(b.status).toBe(201);
    expect(at(b.body, 'name')).toBe('Backend Dev');
    await request(app).post('/v1/designations').set(auth).send({ name: 'android dev' });

    const list = await request(app).get('/v1/designations').set(auth);
    expect(list.body).toEqual([
      { id: expect.any(String) as unknown, name: 'android dev', hasTemplate: false },
      { id: str(b.body, 'id'), name: 'Backend Dev', hasTemplate: false },
    ]);

    const renamed = await request(app)
      .patch(`/v1/designations/${str(b.body, 'id')}`)
      .set(auth)
      .send({ name: 'Backend Engineer' });
    expect(renamed.status).toBe(200);
    expect(at(renamed.body, 'name')).toBe('Backend Engineer');

    const del = await request(app)
      .delete(`/v1/designations/${str(b.body, 'id')}`)
      .set(auth);
    expect(del.status).toBe(204);
    expect(((await request(app).get('/v1/designations').set(auth)).body as unknown[]).length).toBe(
      1,
    );
  });

  it('rejects duplicate names case-insensitively, on create and rename', async () => {
    const { app, auth } = await setup();
    await request(app).post('/v1/designations').set(auth).send({ name: 'Full Stack' });
    const dup = await request(app).post('/v1/designations').set(auth).send({ name: 'FULL STACK ' });
    expect(dup.status).toBe(409);
    expect(errCode(dup)).toBe('DESIGNATION_EXISTS');

    const other = await request(app).post('/v1/designations').set(auth).send({ name: 'QA' });
    const rename = await request(app)
      .patch(`/v1/designations/${str(other.body, 'id')}`)
      .set(auth)
      .send({ name: 'full stack' });
    expect(errCode(rename)).toBe('DESIGNATION_EXISTS');
  });

  it('validates name length and ids', async () => {
    const { app, auth } = await setup();
    const short = await request(app).post('/v1/designations').set(auth).send({ name: 'a' });
    expect(errCode(short)).toBe('VALIDATION_ERROR');
    const long = await request(app)
      .post('/v1/designations')
      .set(auth)
      .send({ name: 'x'.repeat(81) });
    expect(errCode(long)).toBe('VALIDATION_ERROR');
    const badId = await request(app).delete('/v1/designations/not-an-id').set(auth);
    expect(errCode(badId)).toBe('VALIDATION_ERROR');
    const missing = await request(app)
      .patch(`/v1/designations/${new Types.ObjectId().toHexString()}`)
      .set(auth)
      .send({ name: 'Valid' });
    expect(errCode(missing)).toBe('DESIGNATION_NOT_FOUND');
    const missingDel = await request(app)
      .delete(`/v1/designations/${new Types.ObjectId().toHexString()}`)
      .set(auth);
    expect(errCode(missingDel)).toBe('DESIGNATION_NOT_FOUND');
  });

  it('blocks deleting a designation that has a template and reports hasTemplate', async () => {
    const { app, auth, userId } = await setup();
    const d = await request(app).post('/v1/designations').set(auth).send({ name: 'Full Stack' });
    const designationId = str(d.body, 'id');
    await Template.create({
      userId,
      designationId,
      subject: 'S',
      body: 'B',
      resume: { publicId: 'p', fileName: 'r.pdf', bytes: 10, uploadedAt: new Date() },
    });
    const list = await request(app).get('/v1/designations').set(auth);
    expect(at(list.body, '0.hasTemplate')).toBe(true);
    const del = await request(app).delete(`/v1/designations/${designationId}`).set(auth);
    expect(del.status).toBe(409);
    expect(errCode(del)).toBe('DESIGNATION_HAS_TEMPLATE');
  });

  it('requires auth', async () => {
    const res = await request(buildApp()).get('/v1/designations');
    expect(res.status).toBe(401);
  });
});
