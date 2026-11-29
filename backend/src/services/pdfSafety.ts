import { PDFDocument } from 'pdf-lib';
import { AppError } from '../utils/errors.js';

export const MAX_RESUME_BYTES = 5 * 1024 * 1024;

/** PDF names that can run code, launch programs or hide content. */
export const FORBIDDEN_PDF_TOKENS = [
  '/JavaScript',
  '/JS',
  '/Launch',
  '/EmbeddedFile',
  '/RichMedia',
  '/XFA',
] as const;

const invalid = (message: string): AppError => new AppError(400, 'RESUME_INVALID', message);

/**
 * Throws RESUME_INVALID unless the upload is a plain, safe PDF:
 * PDF mimetype, at most 5 MB, starts with %PDF-, parses with pdf-lib,
 * and contains none of the forbidden active-content names.
 */
export async function assertSafePdf(buffer: Buffer, mimetype: string): Promise<void> {
  if (mimetype !== 'application/pdf') throw invalid('The resume must be a PDF file.');
  if (buffer.length === 0) throw invalid('The resume file is empty.');
  if (buffer.length > MAX_RESUME_BYTES) throw invalid('The resume must be 5 MB or smaller.');
  if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') {
    throw invalid('The file is not a valid PDF.');
  }
  const raw = buffer.toString('latin1');
  const found = FORBIDDEN_PDF_TOKENS.find((token) => raw.includes(token));
  if (found) {
    throw invalid('This PDF contains scripts, attachments or active content. Export a plain PDF.');
  }
  let pages: number;
  try {
    // pdf-lib is lenient, so a file it "loads" with zero pages is treated as unreadable.
    const doc = await PDFDocument.load(buffer, { updateMetadata: false });
    pages = doc.getPageCount();
  } catch {
    pages = 0;
  }
  if (pages < 1) throw invalid('The PDF could not be read. Export it again and retry.');
}
