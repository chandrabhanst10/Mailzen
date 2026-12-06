import express, { type Express } from 'express';
import helmet from 'helmet';
import { pinoHttp } from 'pino-http';
import { logger } from './logger.js';
import type { Env } from './config/env.js';
import { createRateLimits } from './middleware/rateLimits.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { requireAuth } from './middleware/auth.js';
import { healthRouter } from './routes/health.js';
import { authRouter } from './routes/auth.js';
import { securityRouter } from './routes/security.js';
import { designationsRouter } from './routes/designations.js';
import { resumeRouter } from './routes/resume.js';
import { templatesRouter } from './routes/templates.js';
import type { ResumeStorage } from './services/storage.js';
import type { MailRelay } from './services/mailRelay.js';
import { mailConnectionRouter } from './routes/mailConnection.js';
import { mailRouter } from './routes/mail.js';
import { sendsRouter } from './routes/sends.js';

export interface AppDeps {
  env: Env;
  storage: ResumeStorage;
  relay: MailRelay;
}

export function createApp(deps: AppDeps): Express {
  const { env, storage, relay } = deps;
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

  const auth = requireAuth(env.JWT_ACCESS_SECRET);
  const quotaDeps = {
    relay,
    encryptionKey: env.ENCRYPTION_KEY,
    dailyLimit: env.DAILY_SEND_LIMIT,
  };
  app.use('/v1/auth', authRouter({ env, relay, storage, limits }));
  app.use('/v1/security', auth, securityRouter());
  app.use('/v1/designations', auth, designationsRouter());
  app.use('/v1/resume', auth, resumeRouter(storage));
  app.use('/v1/templates', auth, templatesRouter(storage, quotaDeps));
  app.use('/v1/mail-connection', auth, mailConnectionRouter(relay, env.ENCRYPTION_KEY));
  app.use('/v1/mail', auth, mailRouter(quotaDeps));
  app.use('/v1/sends', auth, sendsRouter({ ...quotaDeps, limits, timeZone: env.TZ_DISPLAY }));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
