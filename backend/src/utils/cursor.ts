import { Types } from 'mongoose';
import { AppError } from './errors.js';

export interface Cursor {
  at: Date;
  id: Types.ObjectId;
}

export function encodeCursor(at: Date, id: Types.ObjectId): string {
  return Buffer.from(JSON.stringify({ at: at.toISOString(), id: id.toHexString() })).toString(
    'base64url',
  );
}

export function decodeCursor(raw: string): Cursor {
  const bad = new AppError(400, 'VALIDATION_ERROR', 'cursor: invalid cursor');
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
  } catch {
    throw bad;
  }
  if (typeof parsed !== 'object' || parsed === null) throw bad;
  const at = 'at' in parsed && typeof parsed.at === 'string' ? new Date(parsed.at) : null;
  const id = 'id' in parsed && typeof parsed.id === 'string' ? parsed.id : null;
  if (!at || Number.isNaN(at.getTime()) || !id || !Types.ObjectId.isValid(id)) throw bad;
  return { at, id: new Types.ObjectId(id) };
}

/** Mongo filter for "older than the cursor" on a (field desc, _id desc) sort. */
export function olderThan(field: string, cursor: Cursor): Record<string, unknown> {
  return {
    $or: [{ [field]: { $lt: cursor.at } }, { [field]: cursor.at, _id: { $lt: cursor.id } }],
  };
}
