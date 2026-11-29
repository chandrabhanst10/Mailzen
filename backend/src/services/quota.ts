import type { Types } from 'mongoose';
import { Send } from '../models/Send.js';
import type { MailRelay, RelayConfig } from './mailRelay.js';
import { logger } from '../logger.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Sends that use (or will use) Gmail quota in the last 24 h: everything except failed ones. */
export function countRecentSends(userId: Types.ObjectId, now: Date = new Date()): Promise<number> {
  return Send.countDocuments({
    userId,
    queuedAt: { $gte: new Date(now.getTime() - DAY_MS) },
    status: { $ne: 'failed' },
  });
}

export interface QuotaResult {
  remaining: number;
  limit: number;
}

/**
 * remaining = min(limit − sends in the last 24 h, Google's remaining quota).
 * If the relay cannot be asked, only the local count is used.
 */
export async function getQuota(
  userId: Types.ObjectId,
  limit: number,
  relay: MailRelay,
  relayConfig: RelayConfig | null,
): Promise<QuotaResult> {
  const local = Math.max(0, limit - (await countRecentSends(userId)));
  if (!relayConfig) return { remaining: local, limit };
  try {
    const google = await relay.quota(relayConfig);
    return { remaining: Math.max(0, Math.min(local, google)), limit };
  } catch (err: unknown) {
    logger.warn({ err }, 'could not read Google quota; using the local count');
    return { remaining: local, limit };
  }
}
