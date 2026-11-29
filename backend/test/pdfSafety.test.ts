import { describe, expect, it } from 'vitest';
import { assertSafePdf, MAX_RESUME_BYTES } from '../src/services/pdfSafety.js';
import { makeJavaScriptPdf, makeLaunchPdf, makePdf } from './helpers/pdf.js';
import { createCloudinaryStorage } from '../src/services/storage.js';

const PDF = 'application/pdf';

describe('assertSafePdf', () => {
  it('accepts a plain PDF', async () => {
    await expect(assertSafePdf(await makePdf(), PDF)).resolves.toBeUndefined();
  });

  it('rejects a PDF with JavaScript', async () => {
    await expect(assertSafePdf(await makeJavaScriptPdf(), PDF)).rejects.toMatchObject({
      code: 'RESUME_INVALID',
    });
  });

  it('rejects a PDF with a Launch action', async () => {
    await expect(assertSafePdf(await makeLaunchPdf(), PDF)).rejects.toMatchObject({
      code: 'RESUME_INVALID',
    });
  });

  it.each(['/EmbeddedFile', '/RichMedia', '/XFA', '/JS'])('rejects raw %s', async (token) => {
    const base = await makePdf();
    const tampered = Buffer.concat([base, Buffer.from(`\n% ${token}\n`, 'latin1')]);
    await expect(assertSafePdf(tampered, PDF)).rejects.toMatchObject({ code: 'RESUME_INVALID' });
  });

  it('rejects a non-PDF file even with a PDF mimetype', async () => {
    await expect(assertSafePdf(Buffer.from('hello world, not a pdf'), PDF)).rejects.toMatchObject({
      code: 'RESUME_INVALID',
    });
  });

  it('rejects a wrong mimetype', async () => {
    await expect(assertSafePdf(await makePdf(), 'image/png')).rejects.toMatchObject({
      code: 'RESUME_INVALID',
    });
  });

  it('rejects an empty file, a file over 5 MB and a corrupt PDF', async () => {
    await expect(assertSafePdf(Buffer.alloc(0), PDF)).rejects.toMatchObject({
      code: 'RESUME_INVALID',
    });
    const big = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.alloc(MAX_RESUME_BYTES)]);
    await expect(assertSafePdf(big, PDF)).rejects.toThrow(/5 MB/);
    await expect(assertSafePdf(Buffer.from('%PDF-1.7\ngarbage'), PDF)).rejects.toThrow(
      /could not be read/,
    );
  });
});

describe('cloudinary storage', () => {
  it('builds an expiring, signed, authenticated raw download URL', () => {
    const storage = createCloudinaryStorage({
      cloudName: 'demo-cloud',
      apiKey: '1234',
      apiSecret: 'shh',
    });
    const url = new URL(storage.signedUrl('job-mailer/resumes/abc.pdf', 600));
    expect(url.hostname).toBe('api.cloudinary.com');
    expect(url.pathname).toBe('/v1_1/demo-cloud/raw/download');
    expect(url.searchParams.get('type')).toBe('authenticated');
    expect(url.searchParams.get('public_id')).toBe('job-mailer/resumes/abc.pdf');
    expect(url.searchParams.get('signature')).toBeTruthy();
    expect(url.searchParams.get('api_secret')).toBeNull();
    const expiresAt = Number(url.searchParams.get('expires_at'));
    expect(expiresAt - Date.now() / 1000).toBeGreaterThan(590);
    expect(expiresAt - Date.now() / 1000).toBeLessThanOrEqual(600);
  });
});
