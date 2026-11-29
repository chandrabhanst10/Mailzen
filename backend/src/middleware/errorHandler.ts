import type { ErrorRequestHandler, RequestHandler } from 'express';
import * as Sentry from '@sentry/node';
import { AppError, isAppError } from '../utils/errors.js';
import { logger } from '../logger.js';

function readStatusAndType(err: unknown): { status?: number; type?: string } {
  if (typeof err !== 'object' || err === null) return {};
  const out: { status?: number; type?: string } = {};
  if ('status' in err && typeof err.status === 'number') out.status = err.status;
  if ('type' in err && typeof err.type === 'string') out.type = err.type;
  return out;
}

export const notFoundHandler: RequestHandler = (_req, _res, next) => {
  next(new AppError(404, 'NOT_FOUND', 'Route not found'));
};

export const errorHandler: ErrorRequestHandler = (err: unknown, _req, res, next) => {
  if (res.headersSent) {
    next(err);
    return;
  }
  let appErr: AppError;
  if (isAppError(err)) {
    appErr = err;
  } else {
    const { status, type } = readStatusAndType(err);
    if (type === 'entity.parse.failed') {
      appErr = new AppError(400, 'BAD_JSON', 'Request body is not valid JSON');
    } else if (type === 'entity.too.large' || status === 413) {
      appErr = new AppError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
    } else {
      logger.error({ err }, 'unhandled error');
      Sentry.captureException(err);
      appErr = new AppError(500, 'INTERNAL_ERROR', 'Something went wrong');
    }
  }
  res.status(appErr.status).json({
    error: { code: appErr.code, message: appErr.message, ...(appErr.details ?? {}) },
  });
};
