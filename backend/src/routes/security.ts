import { Router } from 'express';
import { z } from 'zod';
import { LoginEvent } from '../models/LoginEvent.js';
import { currentUser } from '../middleware/auth.js';
import { parseOrThrow } from '../middleware/validate.js';
import { decodeCursor, encodeCursor, olderThan } from '../utils/cursor.js';

const PAGE_SIZE = 20;
const querySchema = z.object({ cursor: z.string().max(200).optional() });

export function securityRouter(): Router {
  const router = Router();

  router.get('/login-history', async (req, res) => {
    const query = parseOrThrow(querySchema, req.query);
    const user = currentUser(res);
    const filter: Record<string, unknown> = { userId: user._id };
    if (query.cursor) Object.assign(filter, olderThan('at', decodeCursor(query.cursor)));

    const docs = await LoginEvent.find(filter)
      .sort({ at: -1, _id: -1 })
      .limit(PAGE_SIZE + 1)
      .lean();
    const page = docs.slice(0, PAGE_SIZE);
    const last = page.at(-1);
    res.json({
      items: page.map((e) => ({
        id: e._id.toHexString(),
        at: e.at.toISOString(),
        success: e.success,
        reason: e.reason,
        deviceName: e.deviceName,
        ip: e.ip,
      })),
      nextCursor: docs.length > PAGE_SIZE && last ? encodeCursor(last.at, last._id) : null,
    });
  });

  return router;
}
