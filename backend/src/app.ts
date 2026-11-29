import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { logger } from './logger.js';
import { createRateLimits } from './middleware/rateLimits.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { healthRouter } from './routes/health.js';

export function createApp(): Express {
  const app = express();
  app.disable('x-powered-by');
  // Render puts one proxy in front of the service; needed for correct client IPs.
  app.set('trust proxy', 1);

  app.use(helmet());
  // CORS is intentionally not enabled: the native mobile app does not need it.
  app.use(
    pinoHttp({
      logger,
      // Never log request or response bodies.
      serializers: {
        req: (req: { method?: string; url?: string }) => ({ method: req.method, url: req.url }),
        res: (res: { statusCode?: number }) => ({ statusCode: res.statusCode }),
      },
    }),
  );

  const limits = createRateLimits();
  app.use(healthRouter());
  app.use(limits.global);
  app.use(express.json({ limit: '20kb' }));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
