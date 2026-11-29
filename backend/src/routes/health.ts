import { Router } from 'express';
import { pingDb } from '../db/connect.js';

export function healthRouter(): Router {
  const router = Router();
  router.get('/health', async (_req, res) => {
    const dbOk = await pingDb();
    if (!dbOk) {
      res.status(503).json({
        error: { code: 'SERVICE_UNAVAILABLE', message: 'Database is not reachable' },
      });
      return;
    }
    res.json({ ok: true });
  });
  return router;
}
