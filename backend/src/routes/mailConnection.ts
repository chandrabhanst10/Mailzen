import { Router } from 'express';
import { z } from 'zod';
import { User } from '../models/User.js';
import { currentUser } from '../middleware/auth.js';
import { parseOrThrow } from '../middleware/validate.js';
import { connectRelay } from '../services/mailConnection.js';
import type { MailRelay } from '../services/mailRelay.js';

const putSchema = z.object({
  scriptUrl: z.string().trim().max(500),
  secret: z.string().min(16).max(200),
});

export function mailConnectionRouter(relay: MailRelay, encryptionKey: string): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    const mc = currentUser(res).mailConnection;
    if (!mc) {
      res.json({ connected: false });
      return;
    }
    res.json({
      connected: true,
      senderEmail: mc.senderEmail,
      connectedAt: mc.connectedAt.toISOString(),
    });
  });

  router.put('/', async (req, res) => {
    const body = parseOrThrow(putSchema, req.body);
    const { senderEmail } = await connectRelay(
      currentUser(res)._id,
      { url: body.scriptUrl, secret: body.secret },
      relay,
      encryptionKey,
    );
    res.json({ connected: true, senderEmail });
  });

  router.delete('/', async (_req, res) => {
    await User.updateOne({ _id: currentUser(res)._id }, { $set: { mailConnection: null } });
    res.status(204).end();
  });

  return router;
}
