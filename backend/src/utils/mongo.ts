import { Types } from 'mongoose';
import { AppError } from './errors.js';

/** Validates a route param as a Mongo ObjectId. */
export function parseObjectId(value: unknown, field = 'id'): Types.ObjectId {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) {
    throw new AppError(400, 'VALIDATION_ERROR', `${field}: must be a valid id`);
  }
  return new Types.ObjectId(value);
}

export function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && err.code === 11000;
}
