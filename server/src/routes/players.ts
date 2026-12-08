import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { SavedPlayerModel } from '../models/SavedPlayer.js';

const router = Router();

const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex code');

const createSavedPlayerSchema = z.object({
  name: z.string().trim().min(2, 'Player name must be at least 2 characters').max(40, 'Player name is too long'),
  defaultColor: hexColorSchema.optional()
});

const updateSavedPlayerSchema = z.object({
  name: z.string().trim().min(2, 'Player name must be at least 2 characters').max(40, 'Player name is too long').optional(),
  defaultColor: hexColorSchema.nullable().optional()
});

function toSavedPlayerDto(doc: {
  _id: unknown;
  name: string;
  defaultColor?: string | null;
  createdAt?: Date;
  updatedAt?: Date;
}) {
  return {
    id: String(doc._id),
    name: doc.name,
    defaultColor: doc.defaultColor ?? undefined,
    createdAt: doc.createdAt?.toISOString(),
    updatedAt: doc.updatedAt?.toISOString()
  };
}

router.get('/', async (_request, response) => {
  const players = await SavedPlayerModel.find().sort({ normalizedName: 1 }).lean();
  response.json({ players: players.map(toSavedPlayerDto) });
});

router.post('/', async (request, response) => {
  const parsed = createSavedPlayerSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({
      message: parsed.error.issues[0]?.message ?? 'Invalid player details',
      issues: parsed.error.flatten()
    });
    return;
  }

  const name = parsed.data.name.trim();
  const normalizedName = name.toLowerCase();

  const existing = await SavedPlayerModel.findOne({ normalizedName }).lean();
  if (existing) {
    response.status(409).json({ message: 'Player already exists in saved list' });
    return;
  }

  const created = await SavedPlayerModel.create({
    name,
    normalizedName,
    defaultColor: parsed.data.defaultColor
  });

  response.status(201).json({ player: toSavedPlayerDto(created.toObject()) });
});

router.patch('/:id', async (request, response) => {
  const { id } = request.params;
  if (!mongoose.isValidObjectId(id)) {
    response.status(400).json({ message: 'Invalid player ID' });
    return;
  }

  const parsed = updateSavedPlayerSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(400).json({
      message: parsed.error.issues[0]?.message ?? 'Invalid player details',
      issues: parsed.error.flatten()
    });
    return;
  }

  const updateFields: Record<string, unknown> = {};
  const unsetFields: Record<string, 1> = {};

  if (parsed.data.name !== undefined) {
    const trimmed = parsed.data.name.trim();
    const normalizedName = trimmed.toLowerCase();
    const duplicate = await SavedPlayerModel.findOne({
      normalizedName,
      _id: { $ne: id }
    }).lean();

    if (duplicate) {
      response.status(409).json({ message: 'Another saved player already has that name' });
      return;
    }

    updateFields.name = trimmed;
    updateFields.normalizedName = normalizedName;
  }

  if (parsed.data.defaultColor === null) {
    unsetFields.defaultColor = 1;
  } else if (parsed.data.defaultColor !== undefined) {
    updateFields.defaultColor = parsed.data.defaultColor;
  }

  const updateOp: Record<string, unknown> = {};
  if (Object.keys(updateFields).length > 0) {
    updateOp.$set = updateFields;
  }
  if (Object.keys(unsetFields).length > 0) {
    updateOp.$unset = unsetFields;
  }

  const updated = await SavedPlayerModel.findByIdAndUpdate(id, updateOp, { new: true }).lean();
  if (!updated) {
    response.status(404).json({ message: 'Saved player not found' });
    return;
  }

  response.json({ player: toSavedPlayerDto(updated) });
});

router.delete('/:id', async (request, response) => {
  const { id } = request.params;
  if (!mongoose.isValidObjectId(id)) {
    response.status(400).json({ message: 'Invalid player ID' });
    return;
  }

  const deleted = await SavedPlayerModel.findByIdAndDelete(id).lean();
  if (!deleted) {
    response.status(404).json({ message: 'Saved player not found' });
    return;
  }

  response.json({ deleted: true, id });
});

export default router;
