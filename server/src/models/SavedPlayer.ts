import { Schema, model, type InferSchemaType } from 'mongoose';

const savedPlayerSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    normalizedName: { type: String, required: true, unique: true, index: true },
    defaultColor: { type: String, default: undefined }
  },
  { timestamps: true }
);

export type SavedPlayerDocument = InferSchemaType<typeof savedPlayerSchema>;
export const SavedPlayerModel = model('SavedPlayer', savedPlayerSchema);
