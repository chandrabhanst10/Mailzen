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
