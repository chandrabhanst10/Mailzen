import { Router } from 'express';
import { currentUser } from '../middleware/auth.js';
import { relayConfigOf } from '../services/mailConnection.js';
import { getQuota } from '../services/quota.js';
import type { QuotaDeps } from '../services/sends.js';

export function mailRouter(deps: QuotaDeps): Router {
  const router = Router();
  router.get('/quota', async (_req, res) => {
    const user = currentUser(res);
    res.json(
      await getQuota(
        user._id,
        deps.dailyLimit,
        deps.relay,
        relayConfigOf(user, deps.encryptionKey),
      ),
    );
  });
  return router;
}
