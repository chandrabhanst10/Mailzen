import { rateLimit, type RateLimitRequestHandler } from 'express-rate-limit';
import { AppError } from '../utils/errors.js';

function limiter(windowMs: number, limit: number, message: string): RateLimitRequestHandler {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_req, _res, next) => {
      next(new AppError(429, 'RATE_LIMITED', message));
    },
  });
}

/** A fresh set of limiters per app instance (so tests do not share counters). */
export function createRateLimits() {
  return {
    global: limiter(15 * 60 * 1000, 300, 'Too many requests. Try again later.'),
    login: limiter(15 * 60 * 1000, 10, 'Too many sign-in attempts. Try again in 15 minutes.'),
    register: limiter(
      60 * 60 * 1000,
      5,
      'Too many new accounts from this network. Try again later.',
    ),
    forgotPassword: limiter(15 * 60 * 1000, 5, 'Too many reset requests. Try again in 15 minutes.'),
    resetPassword: limiter(15 * 60 * 1000, 10, 'Too many reset attempts. Try again in 15 minutes.'),
    sends: limiter(60 * 1000, 30, 'Too many sends. Wait a minute and try again.'),
  };
}

export type RateLimits = ReturnType<typeof createRateLimits>;
