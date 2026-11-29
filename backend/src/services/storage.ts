import { randomUUID } from 'node:crypto';
import { v2 as cloudinary, type UploadApiResponse } from 'cloudinary';

export interface StoredFile {
  publicId: string;
  bytes: number;
}

/** Private resume storage. Cloudinary in production, a fake in tests. */
export interface ResumeStorage {
  upload(buffer: Buffer): Promise<StoredFile>;
  delete(publicId: string): Promise<void>;
  /** A short-lived URL that lets the mail relay download the file. */
  signedUrl(publicId: string, ttlSeconds: number): string;
}

export const RESUME_FOLDER = 'job-mailer/resumes';

export interface CloudinaryConfig {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export function createCloudinaryStorage(config: CloudinaryConfig): ResumeStorage {
  cloudinary.config({
    cloud_name: config.cloudName,
    api_key: config.apiKey,
    api_secret: config.apiSecret,
    secure: true,
  });

  return {
    upload(buffer) {
      return new Promise<StoredFile>((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
          {
            resource_type: 'raw',
            type: 'authenticated',
            folder: RESUME_FOLDER,
            // Random id; raw files keep the extension inside the public id.
            public_id: `${randomUUID()}.pdf`,
            overwrite: false,
            use_filename: false,
            unique_filename: false,
          },
          (error, result?: UploadApiResponse) => {
            if (error || !result) {
              reject(new Error(`Cloudinary upload failed: ${error?.message ?? 'no result'}`));
              return;
            }
            resolve({ publicId: result.public_id, bytes: result.bytes });
          },
        );
        stream.end(buffer);
      });
    },

    async delete(publicId) {
      const result: unknown = await cloudinary.uploader.destroy(publicId, {
        resource_type: 'raw',
        type: 'authenticated',
        invalidate: true,
      });
      const status =
        typeof result === 'object' && result !== null && 'result' in result
          ? result.result
          : undefined;
      if (status !== 'ok' && status !== 'not found') {
        throw new Error(`Cloudinary delete failed: ${String(status)}`);
      }
    },

    signedUrl(publicId, ttlSeconds) {
      return cloudinary.utils.private_download_url(publicId, '', {
        resource_type: 'raw',
        type: 'authenticated',
        expires_at: Math.floor(Date.now() / 1000) + ttlSeconds,
      });
    },
  };
}
