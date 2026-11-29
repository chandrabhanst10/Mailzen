import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { User } from '../src/models/User.js';
import { getEnv } from '../src/config/env.js';
import { relayConfigOf } from '../src/services/mailConnection.js';
import { clearTestDb, startTestDb, stopTestDb } from './helpers/db.js';
import { at, errCode } from './helpers/http.js';
import { buildApp, seedAndLogin } from './helpers/app.js';
import { FAKE_RELAY_SECRET, FAKE_SENDER, FakeRelay } from './helpers/fakes.js';

const scriptUrl = 'https://script.google.com/macros/s/AKfy-test/exec';

describe('mail connection', () => {
  beforeAll(startTestDb);
  afterAll(stopTestDb);
  beforeEach(clearTestDb);

  async function setup() {
    const relay = new FakeRelay();
    const app = buildApp({ relay });
    const { accessToken } = await seedAndLogin(app);
    return { app, relay, auth: { Authorization: `Bearer ${accessToken}` } };
  }

  it('starts disconnected, connects after a ping, stores values encrypted', async () => {
    const { app, auth } = await setup();
    expect((await request(app).get('/v1/mail-connection').set(auth)).body).toEqual({
      connected: false,
    });
    const put = await request(app)
      .put('/v1/mail-connection')
      .set(auth)
      .send({ scriptUrl, secret: FAKE_RELAY_SECRET });
    expect(put.status).toBe(200);
    expect(put.body).toEqual({ connected: true, senderEmail: FAKE_SENDER });

    const user = await User.findOne();
    expect(user?.mailConnection?.scriptUrlEnc).not.toContain('script.google.com');
    expect(user?.mailConnection?.secretEnc).not.toContain(FAKE_RELAY_SECRET);
    expect(user && relayConfigOf(user, getEnv().ENCRYPTION_KEY)).toEqual({
      url: scriptUrl,
      secret: FAKE_RELAY_SECRET,
    });

    const get = await request(app).get('/v1/mail-connection').set(auth);
    expect(at(get.body, 'connected')).toBe(true);
    expect(at(get.body, 'senderEmail')).toBe(FAKE_SENDER);
    expect(JSON.stringify(get.body)).not.toContain('script.google.com');
    expect(JSON.stringify(get.body)).not.toContain(FAKE_RELAY_SECRET);

    expect((await request(app).delete('/v1/mail-connection').set(auth)).status).toBe(204);
    expect(at((await request(app).get('/v1/mail-connection').set(auth)).body, 'connected')).toBe(
      false,
    );
  });

  it('rejects a bad secret, an unreachable relay and a bad URL', async () => {
    const { app, auth, relay } = await setup();
    const bad = await request(app)
      .put('/v1/mail-connection')
      .set(auth)
      .send({ scriptUrl, secret: 'wrong-secret-0123456789' });
    expect(errCode(bad)).toBe('MAIL_RELAY_BAD_SECRET');

    relay.unreachable = true;
    const down = await request(app)
      .put('/v1/mail-connection')
      .set(auth)
      .send({ scriptUrl, secret: FAKE_RELAY_SECRET });
    expect(down.status).toBe(502);
    expect(errCode(down)).toBe('MAIL_RELAY_UNREACHABLE');

    const url = await request(app)
      .put('/v1/mail-connection')
      .set(auth)
      .send({ scriptUrl: 'https://example.com/exec', secret: FAKE_RELAY_SECRET });
    expect(errCode(url)).toBe('VALIDATION_ERROR');
    expect((await User.findOne())?.mailConnection).toBeNull();
  });
});
