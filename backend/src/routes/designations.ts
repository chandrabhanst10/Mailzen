import { Router } from 'express';
import { z } from 'zod';
import { Designation, toNameKey } from '../models/Designation.js';
import { Template } from '../models/Template.js';
import { currentUser } from '../middleware/auth.js';
import { parseOrThrow } from '../middleware/validate.js';
import { AppError } from '../utils/errors.js';
import { isDuplicateKeyError, parseObjectId } from '../utils/mongo.js';

const nameSchema = z.object({ name: z.string().trim().min(2).max(80) });

const exists = (): AppError =>
  new AppError(409, 'DESIGNATION_EXISTS', 'A designation with this name already exists.');
const notFound = (): AppError =>
  new AppError(404, 'DESIGNATION_NOT_FOUND', 'Designation not found.');

export function designationsRouter(): Router {
  const router = Router();

  router.get('/', async (_req, res) => {
    const userId = currentUser(res)._id;
    const [designations, templates] = await Promise.all([
      Designation.find({ userId }).sort({ nameKey: 1 }).lean(),
      Template.find({ userId }, { designationId: 1 }).lean(),
    ]);
    const withTemplate = new Set(templates.map((t) => t.designationId.toHexString()));
    res.json(
      designations.map((d) => ({
        id: d._id.toHexString(),
        name: d.name,
        hasTemplate: withTemplate.has(d._id.toHexString()),
      })),
    );
  });

  router.post('/', async (req, res) => {
    const { name } = parseOrThrow(nameSchema, req.body);
    const userId = currentUser(res)._id;
    try {
      const d = await Designation.create({ userId, name, nameKey: toNameKey(name) });
      res.status(201).json({ id: d.id, name: d.name });
    } catch (err: unknown) {
      if (isDuplicateKeyError(err)) throw exists();
      throw err;
    }
  });

  router.patch('/:id', async (req, res) => {
    const id = parseObjectId(req.params.id);
    const { name } = parseOrThrow(nameSchema, req.body);
    const userId = currentUser(res)._id;
    try {
      const d = await Designation.findOneAndUpdate(
        { _id: id, userId },
        { $set: { name, nameKey: toNameKey(name) } },
        { returnDocument: 'after', runValidators: true },
      );
      if (!d) throw notFound();
      res.json({ id: d.id, name: d.name });
    } catch (err: unknown) {
      if (isDuplicateKeyError(err)) throw exists();
      throw err;
    }
  });

  router.delete('/:id', async (req, res) => {
    const id = parseObjectId(req.params.id);
    const userId = currentUser(res)._id;
    const d = await Designation.findOne({ _id: id, userId });
    if (!d) throw notFound();
    if (await Template.exists({ userId, designationId: id })) {
      throw new AppError(
        409,
        'DESIGNATION_HAS_TEMPLATE',
        "This designation has a template, so it can't be deleted. Delete its template first.",
      );
    }
    await d.deleteOne();
    res.status(204).end();
  });

  return router;
}
