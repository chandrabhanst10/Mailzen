import { Schema, model, type Types } from 'mongoose';

export interface ResumeFile {
  publicId: string;
  fileName: string;
  bytes: number;
  uploadedAt: Date;
}

export interface TemplateAttrs {
  userId: Types.ObjectId;
  designationId: Types.ObjectId;
  subject: string;
  body: string;
  /** Optional override; without it the account's default resume is attached. */
  resume: ResumeFile | null;
  createdAt: Date;
  updatedAt: Date;
}

const resumeSchema = new Schema<ResumeFile>(
  {
    publicId: { type: String, required: true },
    fileName: { type: String, required: true },
    bytes: { type: Number, required: true },
    uploadedAt: { type: Date, required: true },
  },
  { _id: false },
);

const templateSchema = new Schema<TemplateAttrs>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    designationId: { type: Schema.Types.ObjectId, ref: 'Designation', required: true },
    subject: { type: String, required: true, minlength: 1, maxlength: 200 },
    body: { type: String, required: true, minlength: 1, maxlength: 5000 },
    resume: { type: resumeSchema, default: null },
  },
  { timestamps: true },
);

templateSchema.index({ userId: 1, designationId: 1 }, { unique: true });

export const Template = model<TemplateAttrs>('Template', templateSchema);
