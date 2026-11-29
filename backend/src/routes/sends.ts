import { Router } from 'express';
import { z } from 'zod';
import { currentUser } from '../middleware/auth.js';
import { Send, SEND_STATUSES } from '../models/Send.js';
import { AppError } from '../utils/errors.js';
import { escapeRegex } from '../utils/escapeRegex.js';
import { startOfDayIn } from '../utils/time.js';
import { decodeCursor, encodeCursor, olderThan } from '../utils/cursor.js';
import { parseObjectId } from '../utils/mongo.js';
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

const statusList = z
  .string()
  .transform((v) => v.split(',').map((s) => s.trim()))
  .pipe(z.array(z.enum(SEND_STATUSES)).min(1).max(4));

const listSchema = z.object({
  q: z.string().trim().max(100).optional(),
  status: statusList.optional(),
  cursor: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(30).default(20),
});

export interface SendDeps extends QuotaDeps {
  limits: RateLimits;
  timeZone: string;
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
      fromName: draft.fromName,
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

  router.get('/', async (req, res) => {
    const query = parseOrThrow(listSchema, req.query);
    const userId = currentUser(res)._id;

    const filter: Record<string, unknown> = { userId };
    const and: Record<string, unknown>[] = [];
    if (query.q) {
      const re = new RegExp(escapeRegex(query.q), 'i');
      and.push({ $or: [{ hrEmail: re }, { company: re }, { designationName: re }] });
    }
    if (query.status) filter.status = { $in: query.status };
    if (query.cursor) and.push(olderThan('queuedAt', decodeCursor(query.cursor)));
    if (and.length > 0) filter.$and = and;

    const todayStart = startOfDayIn(deps.timeZone);
    const [docs, total, today, failed] = await Promise.all([
      Send.find(filter)
        .sort({ queuedAt: -1, _id: -1 })
        .limit(query.limit + 1)
        .lean(),
      Send.countDocuments({ userId, status: 'sent' }),
      Send.countDocuments({ userId, status: 'sent', sentAt: { $gte: todayStart } }),
      Send.countDocuments({ userId, status: 'failed' }),
    ]);
    const page = docs.slice(0, query.limit);
    const last = page.at(-1);
    res.json({
      items: page.map((s) => ({
        id: s._id.toHexString(),
        hrEmail: s.hrEmail,
        company: s.company,
        designationName: s.designationName,
        subject: s.subject,
        resumeFileName: s.resumeFileName,
        status: s.status,
        attempts: s.attempts,
        lastError: s.lastError,
        queuedAt: s.queuedAt.toISOString(),
        sentAt: s.sentAt ? s.sentAt.toISOString() : null,
      })),
      nextCursor: docs.length > query.limit && last ? encodeCursor(last.queuedAt, last._id) : null,
      summary: { total, today, failed },
    });
  });

  router.post('/:id/retry', async (req, res) => {
    const id = parseObjectId(req.params.id);
    const userId = currentUser(res)._id;
    const send = await Send.findOneAndUpdate(
      { _id: id, userId, status: 'failed' },
      {
        $set: {
          status: 'queued',
          attempts: 0,
          nextAttemptAt: new Date(),
          lockedAt: null,
          lastError: null,
        },
      },
      { returnDocument: 'after' },
    );
    if (!send) {
      if (await Send.exists({ _id: id, userId })) {
        throw new AppError(409, 'SEND_NOT_FAILED', 'Only failed emails can be retried.');
      }
      throw new AppError(404, 'SEND_NOT_FOUND', 'Email not found.');
    }
    res.status(202).json({ id: send.id, status: send.status });
  });

  return router;
}
