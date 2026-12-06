import { Router, type Request } from 'express';
import { basename } from 'node:path';
import { z } from 'zod';
import type { Types } from 'mongoose';
import { Designation } from '../models/Designation.js';
import { Template, type ResumeFile } from '../models/Template.js';
import { currentUser } from '../middleware/auth.js';
import { resumeUpload } from '../middleware/upload.js';
import { parseOrThrow } from '../middleware/validate.js';
import { assertSafePdf } from '../services/pdfSafety.js';
import type { ResumeStorage } from '../services/storage.js';
import { logger } from '../logger.js';
import { queueTestMail, type QuotaDeps } from '../services/sends.js';
import { AppError } from '../utils/errors.js';
import { unknownPlaceholders } from '../utils/render.js';
import { isDuplicateKeyError, parseObjectId } from '../utils/mongo.js';

const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'must be a valid id');
// Only {{company}} is filled in; any other {{...}} would reach the recruiter as typed.
const onlyCompanyToken = (v: string) => unknownPlaceholders(v).length === 0;
const onlyCompanyError = {
  error: 'Only {{company}} can be used. Remove other {{...}} placeholders.',
};
const subject = z.string().trim().min(1).max(200).refine(onlyCompanyToken, onlyCompanyError);
const body = z.string().min(1).max(5000).refine(onlyCompanyToken, onlyCompanyError);

const createSchema = z.object({ designationId: objectId, subject, body });
const updateSchema = z.object({
  designationId: objectId.optional(),
  subject: subject.optional(),
  body: body.optional(),
});

const templateNotFound = (): AppError =>
  new AppError(404, 'TEMPLATE_NOT_FOUND', 'Template not found.');
const templateExists = (): AppError =>
  new AppError(409, 'TEMPLATE_EXISTS', 'This designation already has a template.');

export function resumeSummary(r: ResumeFile | null): { fileName: string; bytes: number } | null {
  return r ? { fileName: r.fileName, bytes: r.bytes } : null;
}

/** Keeps a display-safe file name ending in .pdf. */
export function cleanFileName(original: string): string {
  const cleaned = basename(original)
    .replace(/[\p{Cc}/\\]/gu, '')
    .trim()
    .slice(0, 120);
  const name = cleaned === '' ? 'Resume' : cleaned;
  return name.toLowerCase().endsWith('.pdf') ? name : `${name}.pdf`;
}

async function storeResume(storage: ResumeStorage, file: Express.Multer.File): Promise<ResumeFile> {
  await assertSafePdf(file.buffer, file.mimetype);
  const stored = await storage.upload(file.buffer);
  return {
    publicId: stored.publicId,
    fileName: cleanFileName(file.originalname),
    bytes: stored.bytes,
    uploadedAt: new Date(),
  };
}

async function deleteQuietly(storage: ResumeStorage, publicId: string): Promise<void> {
  try {
    await storage.delete(publicId);
  } catch (err: unknown) {
    // The template change already succeeded; an orphaned private file is harmless.
    logger.error({ err, publicId }, 'failed to delete old resume from storage');
  }
}

async function findDesignation(userId: Types.ObjectId, id: string) {
  const designation = await Designation.findOne({ _id: id, userId });
  if (!designation) {
    throw new AppError(404, 'DESIGNATION_NOT_FOUND', 'Designation not found.');
  }
  return designation;
}

function uploadedFile(req: Request): Express.Multer.File | undefined {
  return req.file;
}

export function templatesRouter(storage: ResumeStorage, quotaDeps: QuotaDeps): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    const userId = currentUser(res)._id;
    const [templates, designations] = await Promise.all([
      Template.find({ userId }).lean(),
      Designation.find({ userId }).lean(),
    ]);
    const names = new Map(designations.map((d) => [d._id.toHexString(), d.name]));
    const items = templates
      .map((t) => ({
        id: t._id.toHexString(),
        designationId: t.designationId.toHexString(),
        designationName: names.get(t.designationId.toHexString()) ?? '',
        subject: t.subject,
        resume: resumeSummary(t.resume),
      }))
      .sort((a, b) => a.designationName.localeCompare(b.designationName));
    res.json(items);
  });

  router.get('/:id', async (req, res) => {
    const id = parseObjectId(req.params.id);
    const userId = currentUser(res)._id;
    const t = await Template.findOne({ _id: id, userId }).lean();
    if (!t) throw templateNotFound();
    const d = await Designation.findOne({ _id: t.designationId, userId }).lean();
    res.json({
      id: t._id.toHexString(),
      designationId: t.designationId.toHexString(),
      designationName: d?.name ?? '',
      subject: t.subject,
      body: t.body,
      resume: t.resume
        ? {
            fileName: t.resume.fileName,
            bytes: t.resume.bytes,
            uploadedAt: t.resume.uploadedAt.toISOString(),
          }
        : null,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    });
  });

  router.post('/', resumeUpload, async (req, res) => {
    const input = parseOrThrow(createSchema, req.body);
    const userId = currentUser(res)._id;
    const designation = await findDesignation(userId, input.designationId);
    if (await Template.exists({ userId, designationId: designation._id })) throw templateExists();
    const file = uploadedFile(req);
    const resume = file ? await storeResume(storage, file) : null;
    try {
      const t = await Template.create({
        userId,
        designationId: designation._id,
        subject: input.subject,
        body: input.body,
        resume,
      });
      res.status(201).json({
        id: t.id,
        designationId: designation.id,
        designationName: designation.name,
        subject: t.subject,
        body: t.body,
        resume: resumeSummary(resume),
      });
    } catch (err: unknown) {
      if (resume) await deleteQuietly(storage, resume.publicId);
      if (isDuplicateKeyError(err)) throw templateExists();
      throw err;
    }
  });

  router.patch('/:id', resumeUpload, async (req, res) => {
    const id = parseObjectId(req.params.id);
    const input = parseOrThrow(updateSchema, req.body);
    const userId = currentUser(res)._id;
    const t = await Template.findOne({ _id: id, userId });
    if (!t) throw templateNotFound();

    let designation = await Designation.findOne({ _id: t.designationId, userId });
    if (input.designationId && input.designationId !== t.designationId.toHexString()) {
      designation = await findDesignation(userId, input.designationId);
      if (await Template.exists({ userId, designationId: designation._id })) {
        throw templateExists();
      }
      t.designationId = designation._id;
    }
    if (input.subject !== undefined) t.subject = input.subject;
    if (input.body !== undefined) t.body = input.body;

    const file = uploadedFile(req);
    const oldPublicId = t.resume?.publicId;
    let newResume: ResumeFile | undefined;
    if (file) {
      newResume = await storeResume(storage, file);
      t.resume = newResume;
    }
    try {
      await t.save();
    } catch (err: unknown) {
      if (newResume) await deleteQuietly(storage, newResume.publicId);
      if (isDuplicateKeyError(err)) throw templateExists();
      throw err;
    }
    // Only after the new file is saved: remove the old one.
    if (newResume && oldPublicId) await deleteQuietly(storage, oldPublicId);

    res.json({
      id: t.id,
      designationId: t.designationId.toHexString(),
      designationName: designation?.name ?? '',
      subject: t.subject,
      body: t.body,
      resume: resumeSummary(t.resume),
    });
  });

  router.post('/:id/test', async (req, res) => {
    const id = parseObjectId(req.params.id);
    const send = await queueTestMail(currentUser(res), id, quotaDeps);
    // Same shape as POST /v1/sends.
    res.status(202).json({ id: send.id, status: send.status });
  });

  router.delete('/:id', async (req, res) => {
    const id = parseObjectId(req.params.id);
    const userId = currentUser(res)._id;
    const t = await Template.findOneAndDelete({ _id: id, userId });
    if (!t) throw templateNotFound();
    if (t.resume) await deleteQuietly(storage, t.resume.publicId);
    res.status(204).end();
  });

  return router;
}
