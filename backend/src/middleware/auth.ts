import type { Request, RequestHandler, Response } from 'express';
import { User, type UserDoc } from '../models/User.js';
import { verifyAccessToken } from '../services/tokens.js';
import { AppError } from '../utils/errors.js';

export function requireAuth(jwtSecret: string): RequestHandler {
  return async (req, res, next) => {
    const header = req.get('authorization') ?? '';
    const match = /^Bearer\s+(.+)$/i.exec(header);
    const token = match?.[1];
    if (!token) throw new AppError(401, 'UNAUTHORIZED', 'Sign in required');
    const claims = verifyAccessToken(jwtSecret, token);
    const user = await User.findById(claims.sub);
    if (!user || user.tokenVersion !== claims.tv) {
      throw new AppError(401, 'UNAUTHORIZED', 'Your session has ended. Please sign in again.');
    }
    res.locals.user = user;
    next();
  };
}

/** The authenticated user, set by requireAuth. */
export function currentUser(res: Response): UserDoc {
  const user: unknown = res.locals.user;
  if (!(user instanceof User)) throw new AppError(401, 'UNAUTHORIZED', 'Sign in required');
  return user;
}

export function clientIp(req: Request): string {
  return req.ip ?? 'unknown';
}
