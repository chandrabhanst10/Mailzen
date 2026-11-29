import {
  RelayError,
  type MailRelay,
  type RelayConfig,
  type RelayErrorCode,
  type RelaySendPayload,
} from '../../src/services/mailRelay.js';
import type { ResumeStorage } from '../../src/services/storage.js';

export class FakeStorage implements ResumeStorage {
  readonly files = new Map<string, Buffer>();
  readonly deleted: string[] = [];
  private counter = 0;
  failUploads = false;

  upload(buffer: Buffer): Promise<{ publicId: string; bytes: number }> {
    if (this.failUploads) return Promise.reject(new Error('upload failed'));
    this.counter += 1;
    const publicId = `job-mailer/resumes/fake-${this.counter}.pdf`;
    this.files.set(publicId, buffer);
    return Promise.resolve({ publicId, bytes: buffer.length });
  }

  delete(publicId: string): Promise<void> {
    this.files.delete(publicId);
    this.deleted.push(publicId);
    return Promise.resolve();
  }

  signedUrl(publicId: string, ttlSeconds: number): string {
    return `https://fake.storage/${encodeURIComponent(publicId)}?ttl=${ttlSeconds}`;
  }
}

export const FAKE_RELAY_SECRET = 'fake-relay-secret-0123456789';
export const FAKE_SENDER = 'sender@gmail.com';

export class FakeRelay implements MailRelay {
  readonly sent: RelaySendPayload[] = [];
  remaining = 100;
  /** Error codes to throw from send(), consumed one per call. */
  sendFailures: RelayErrorCode[] = [];
  unreachable = false;

  private check(config: RelayConfig): void {
    if (this.unreachable) throw new RelayError('RELAY_UNREACHABLE');
    if (config.secret !== FAKE_RELAY_SECRET) throw new RelayError('RELAY_BAD_SECRET');
  }

  async ping(config: RelayConfig): Promise<{ senderEmail: string }> {
    await Promise.resolve(); // behave like real async I/O
    this.check(config);
    return { senderEmail: FAKE_SENDER };
  }

  async quota(config: RelayConfig): Promise<number> {
    await Promise.resolve();
    this.check(config);
    return this.remaining;
  }

  async send(config: RelayConfig, payload: RelaySendPayload): Promise<void> {
    await Promise.resolve();
    this.check(config);
    const failure = this.sendFailures.shift();
    if (failure) throw new RelayError(failure);
    this.sent.push(payload);
    this.remaining -= 1;
  }
}
