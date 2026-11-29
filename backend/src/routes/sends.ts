import { Router } from 'express';
import { z } from 'zod';
import { currentUser } from '../middleware/auth.js';
import { parseOrThrow } from '../middleware/validate.js';
import type { RateLimits } from '../middleware/rateLimits.js';
import {
  assertQuotaLeft,
  buildDraft,
  findByClientRequestId,
  findPreviousSend,
  mailNotConnected,
  queueSend,
  type QuotaDeps,
} from '../services/sends.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'must be a valid id');
const draftSchema = z.object({
  hrEmail: z.email().max(254),
  company: z.string().trim().min(1).max(100),
  designationId: objectId,
});
const sendSchema = draftSchema.extend({ clientRequestId: z.uuid() });

export interface SendDeps extends QuotaDeps {
  limits: RateLimits;
}

export function sendsRouter(deps: SendDeps): Router {
  const router = Router();

  router.post('/preview', async (req, res) => {
    const input = parseOrThrow(draftSchema, req.body);
    const user = currentUser(res);
    const draft = await buildDraft(user, input);
    const previous = await findPreviousSend(user._id, draft.to);
    res.json({
      to: draft.to,
      from: draft.from,
      subject: draft.subject,
      body: draft.body,
      resume: { fileName: draft.resumeFileName, bytes: draft.resumeBytes },
      duplicate: previous
        ? {
            queuedAt: previous.queuedAt.toISOString(),
            designationName: previous.designationName,
            company: previous.company,
          }
        : null,
    });
  });

  router.post('/', deps.limits.sends, async (req, res) => {
    const input = parseOrThrow(sendSchema, req.body);
    const user = currentUser(res);

    // Same request id again (double tap, network retry): return the existing send.
    const existing = await findByClientRequestId(user._id, input.clientRequestId);
    if (existing) {
      res.status(200).json({ id: existing.id, status: existing.status });
      return;
    }
    if (!user.mailConnection) throw mailNotConnected();
    const draft = await buildDraft(user, input);
    await assertQuotaLeft(user, deps.dailyLimit, deps.relay, deps.encryptionKey);
    const { send, created } = await queueSend(user, input.clientRequestId, draft);
    res.status(created ? 202 : 200).json({ id: send.id, status: send.status });
  });

  return router;
}
