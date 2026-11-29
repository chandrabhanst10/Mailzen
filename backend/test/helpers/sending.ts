import request from 'supertest';
import type { Express } from 'express';
import { FAKE_RELAY_SECRET } from './fakes.js';
import { makePdf } from './pdf.js';
import { str } from './http.js';

export const SCRIPT_URL = 'https://script.google.com/macros/s/AKfy-test/exec';

/** Connects the fake relay and creates one designation with a template. */
export async function prepareSending(
  app: Express,
  auth: Record<string, string>,
  opts: { connect?: boolean; name?: string } = {},
): Promise<{ designationId: string; templateId: string }> {
  if (opts.connect !== false) {
    await request(app)
      .put('/v1/mail-connection')
      .set(auth)
      .send({ scriptUrl: SCRIPT_URL, secret: FAKE_RELAY_SECRET });
  }
  const designationId = str(
    (
      await request(app)
        .post('/v1/designations')
        .set(auth)
        .send({ name: opts.name ?? 'Full Stack Developer' })
    ).body,
    'id',
  );
  const templateId = str(
    (
      await request(app)
        .post('/v1/templates')
        .set(auth)
        .field('designationId', designationId)
        .field('subject', 'Application at {{company}}')
        .field('body', 'Dear {{company}} team,\nPlease find my resume attached.')
        .attach('resume', await makePdf(), {
          filename: 'Resume_FullStack.pdf',
          contentType: 'application/pdf',
        })
    ).body,
    'id',
  );
  return { designationId, templateId };
}
