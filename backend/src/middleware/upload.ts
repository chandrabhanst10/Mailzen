import type { RequestHandler } from 'express';
import multer from 'multer';
import { MAX_RESUME_BYTES } from '../services/pdfSafety.js';
import { AppError } from '../utils/errors.js';

const upload = multer({
  storage: multer.memoryStorage(),
  // The app sends UTF-8 file names without an explicit charset.
  defParamCharset: 'utf8',
  limits: { fileSize: MAX_RESUME_BYTES, files: 1, fields: 10, fieldSize: 20 * 1024 },
});

/** Accepts one optional `resume` file (≤ 5 MB) plus text fields. */
export const resumeUpload: RequestHandler = (req, res, next) => {
  upload.single('resume')(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        next(new AppError(400, 'RESUME_INVALID', 'The resume must be 5 MB or smaller.'));
        return;
      }
      next(new AppError(400, 'VALIDATION_ERROR', `Upload error: ${err.message}`));
      return;
    }
    next(err);
  });
};
