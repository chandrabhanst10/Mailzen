import { Router } from 'express';
import { User } from '../models/User.js';
import type { ResumeFile } from '../models/Template.js';
import { currentUser } from '../middleware/auth.js';
import { resumeUpload } from '../middleware/upload.js';
import { assertSafePdf } from '../services/pdfSafety.js';
import type { ResumeStorage } from '../services/storage.js';
import { logger } from '../logger.js';
import { AppError } from '../utils/errors.js';
import { cleanFileName } from './templates.js';

function view(r: ResumeFile | null | undefined) {
  return r
    ? { fileName: r.fileName, bytes: r.bytes, uploadedAt: r.uploadedAt.toISOString() }
    : null;
}

async function deleteQuietly(storage: ResumeStorage, publicId: string): Promise<void> {
  try {
    await storage.delete(publicId);
  } catch (err: unknown) {
    // The change already succeeded; an orphaned private file is harmless.
    logger.error({ err, publicId }, 'failed to delete old resume from storage');
  }
}

/** The account's default resume: attached to every mail unless a template has its own. */
export function resumeRouter(storage: ResumeStorage): Router {
  const router = Router();

  router.get('/', (_req, res) => {
    res.json({ resume: view(currentUser(res).resume) });
  });

  router.put('/', resumeUpload, async (req, res) => {
    const file = req.file;
    if (!file) throw new AppError(400, 'RESUME_REQUIRED', 'Attach a resume PDF.');
    const user = currentUser(res);
    await assertSafePdf(file.buffer, file.mimetype);
    const stored = await storage.upload(file.buffer);
    const next: ResumeFile = {
      publicId: stored.publicId,
      fileName: cleanFileName(file.originalname),
      bytes: stored.bytes,
      uploadedAt: new Date(),
    };
    const previous = user.resume?.publicId;
    try {
      await User.updateOne({ _id: user._id }, { $set: { resume: next } });
    } catch (err: unknown) {
      await deleteQuietly(storage, next.publicId);
      throw err;
    }
    if (previous) await deleteQuietly(storage, previous);
    res.json({ resume: view(next) });
  });

  router.delete('/', async (_req, res) => {
    const user = currentUser(res);
    const previous = user.resume?.publicId;
    await User.updateOne({ _id: user._id }, { $set: { resume: null } });
    if (previous) await deleteQuietly(storage, previous);
    res.status(204).end();
  });

  return router;
}
