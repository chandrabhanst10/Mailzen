import { Send, MAX_SEND_ATTEMPTS, type SendDoc, type SendErrorCode } from '../models/Send.js';
import { User } from '../models/User.js';
import { relayConfigOf } from '../services/mailConnection.js';
import { RelayError, type MailRelay } from '../services/mailRelay.js';
import type { ResumeStorage } from '../services/storage.js';
import { logger } from '../logger.js';

export const POLL_INTERVAL_MS = 5_000;
export const STUCK_AFTER_MS = 5 * 60 * 1000;
export const SIGNED_URL_TTL_SECONDS = 10 * 60;
/** Wait before retry n (after failed attempt n). */
export const BACKOFF_MS = [30_000, 2 * 60_000, 10 * 60_000] as const;

export interface WorkerDeps {
  relay: MailRelay;
  storage: ResumeStorage;
  encryptionKey: string;
}

class PermanentFailure extends Error {
  constructor(readonly code: SendErrorCode) {
    super(code);
  }
}

function errorCodeOf(err: unknown): SendErrorCode {
  if (err instanceof PermanentFailure) return err.code;
  if (err instanceof RelayError) {
    switch (err.code) {
      case 'RELAY_TIMEOUT':
      case 'RELAY_BAD_SECRET':
      case 'QUOTA_EXCEEDED':
      case 'ATTACHMENT_FETCH_FAILED':
        return err.code;
      default:
        return 'UNKNOWN';
    }
  }
  return 'UNKNOWN';
}

export class MailWorker {
  private timer: NodeJS.Timeout | undefined;
  private running = false;

  constructor(private readonly deps: WorkerDeps) {}

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.tick();
    }, POLL_INTERVAL_MS);
    logger.info('mail worker started');
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = undefined;
  }

  /** One polling round: re-queue stuck jobs, then claim and process one job. */
  async tick(now: Date = new Date()): Promise<SendDoc | null> {
    if (this.running) return null;
    this.running = true;
    try {
      await this.requeueStuck(now);
      const job = await Send.findOneAndUpdate(
        { status: 'queued', nextAttemptAt: { $lte: now } },
        { $set: { status: 'processing', lockedAt: now } },
        { sort: { nextAttemptAt: 1 }, returnDocument: 'after' },
      );
      if (!job) return null;
      await this.process(job, now);
      return job;
    } catch (err: unknown) {
      logger.error({ err }, 'mail worker tick failed');
      return null;
    } finally {
      this.running = false;
    }
  }

  private async requeueStuck(now: Date): Promise<void> {
    const res = await Send.updateMany(
      { status: 'processing', lockedAt: { $lt: new Date(now.getTime() - STUCK_AFTER_MS) } },
      { $set: { status: 'queued', lockedAt: null, nextAttemptAt: now } },
    );
    if (res.modifiedCount > 0) logger.warn({ count: res.modifiedCount }, 're-queued stuck sends');
  }

  private async process(job: SendDoc, now: Date): Promise<void> {
    try {
      const user = await User.findById(job.userId);
      const config = user ? relayConfigOf(user, this.deps.encryptionKey) : null;
      if (!config) throw new PermanentFailure('MAIL_NOT_CONNECTED');

      const remaining = await this.deps.relay.quota(config);
      if (remaining < 1) throw new PermanentFailure('QUOTA_EXCEEDED');

      await this.deps.relay.send(config, {
        to: job.hrEmail,
        subject: job.subject,
        body: job.body,
        attachmentUrl: this.deps.storage.signedUrl(job.resumePublicId, SIGNED_URL_TTL_SECONDS),
        attachmentName: job.resumeFileName,
        // The From name is the account holder's own name, exactly as they entered it.
        senderName: user?.name ?? '',
      });
      job.status = 'sent';
      job.sentAt = new Date();
      job.lockedAt = null;
      job.lastError = null;
      await job.save();
      logger.info({ sendId: job.id }, 'mail sent');
    } catch (err: unknown) {
      const code = errorCodeOf(err);
      const attempts = job.attempts + 1;
      const permanent = err instanceof PermanentFailure || code === 'QUOTA_EXCEEDED';
      job.attempts = Math.min(attempts, MAX_SEND_ATTEMPTS);
      job.lastError = code;
      job.lockedAt = null;
      if (permanent || attempts >= MAX_SEND_ATTEMPTS) {
        job.status = 'failed';
      } else {
        job.status = 'queued';
        job.nextAttemptAt = new Date(now.getTime() + (BACKOFF_MS[attempts - 1] ?? 0));
      }
      await job.save();
      logger.warn({ sendId: job.id, code, attempts, status: job.status }, 'mail send failed');
    }
  }
}
