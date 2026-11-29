import { Schema, model, type Types } from 'mongoose';

export interface DesignationAttrs {
  userId: Types.ObjectId;
  name: string;
  nameKey: string;
  createdAt: Date;
  updatedAt: Date;
}

const designationSchema = new Schema<DesignationAttrs>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    name: { type: String, required: true, trim: true, minlength: 2, maxlength: 80 },
    nameKey: { type: String, required: true },
  },
  { timestamps: true },
);

designationSchema.index({ userId: 1, nameKey: 1 }, { unique: true });

export const Designation = model<DesignationAttrs>('Designation', designationSchema);

export function toNameKey(name: string): string {
  return name.trim().toLowerCase();
}
