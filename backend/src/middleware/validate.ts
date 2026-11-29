import type { RequestHandler } from 'express';
import type { z } from 'zod';
import { AppError } from '../utils/errors.js';

function toAppError(error: z.ZodError): AppError {
  const first = error.issues[0];
  const path = first && first.path.length > 0 ? `${first.path.join('.')}: ` : '';
  return new AppError(400, 'VALIDATION_ERROR', `${path}${first?.message ?? 'Invalid input'}`, {
    fields: error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
  });
}

/** Parses `schema` against `value` or throws a VALIDATION_ERROR AppError. */
export function parseOrThrow<S extends z.ZodType>(schema: S, value: unknown): z.infer<S> {
  const result = schema.safeParse(value);
  if (!result.success) throw toAppError(result.error);
  return result.data;
}

/** Validates req.body and stores the parsed value in res.locals.body. */
export function validateBody(schema: z.ZodType): RequestHandler {
  return (req, res, next) => {
    res.locals.body = parseOrThrow(schema, req.body ?? {});
    next();
  };
}
