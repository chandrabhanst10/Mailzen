/**
 * Live check (not part of `npm test`): uploads a sample PDF to the real Cloudinary account,
 * downloads it through the signed URL, then deletes it.
 * Run: npx tsx --env-file=.env test/live/cloudinary-smoke.ts
 */
import { getEnv } from '../../src/config/env.js';
import { assertSafePdf } from '../../src/services/pdfSafety.js';
import { createCloudinaryStorage } from '../../src/services/storage.js';
import { makePdf } from '../helpers/pdf.js';

const env = getEnv();
const storage = createCloudinaryStorage({
  cloudName: env.CLOUDINARY_CLOUD_NAME,
  apiKey: env.CLOUDINARY_API_KEY,
  apiSecret: env.CLOUDINARY_API_SECRET,
});
const pdf = await makePdf('Live smoke test');
await assertSafePdf(pdf, 'application/pdf');
const stored = await storage.upload(pdf);
console.log('uploaded', stored);
const res = await fetch(storage.signedUrl(stored.publicId, 600));
const body = Buffer.from(await res.arrayBuffer());
console.log(
  'signed download',
  res.status,
  body.length,
  'bytes, starts with',
  body.subarray(0, 5).toString(),
);
await storage.delete(stored.publicId);
const after = await fetch(storage.signedUrl(stored.publicId, 600));
console.log('after delete, download status', after.status);
