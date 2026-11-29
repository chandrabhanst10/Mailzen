import { Schema, model, type HydratedDocument, type Types } from 'mongoose';

export const SEND_STATUSES = ['queued', 'processing', 'sent', 'failed'] as const;
export type SendStatus = (typeof SEND_STATUSES)[number];

export const SEND_ERROR_CODES = [
  'RELAY_TIMEOUT',
  'RELAY_BAD_SECRET',
  'QUOTA_EXCEEDED',
  'ATTACHMENT_FETCH_FAILED',
  'MAIL_NOT_CONNECTED',
  'UNKNOWN',
] as const;
export type SendErrorCode = (typeof SEND_ERROR_CODES)[number];

export const MAX_SEND_ATTEMPTS = 3;

export interface SendAttrs {
  userId: Types.ObjectId;
  clientRequestId: string;
  hrEmail: string;
  company: string;
  designationId: Types.ObjectId;
  designationName: string;
  templateId: Types.ObjectId;
  subject: string;
  body: string;
  resumePublicId: string;
  resumeFileName: string;
  status: SendStatus;
  attempts: number;
  nextAttemptAt: Date;
  lockedAt: Date | null;
  lastError: SendErrorCode | null;
  queuedAt: Date;
  sentAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type SendDoc = HydratedDocument<SendAttrs>;

const sendSchema = new Schema<SendAttrs>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    clientRequestId: { type: String, required: true },
    hrEmail: { type: String, required: true, lowercase: true, trim: true },
    company: { type: String, required: true, trim: true, minlength: 1, maxlength: 100 },
    designationId: { type: Schema.Types.ObjectId, ref: 'Designation', required: true },
    designationName: { type: String, required: true },
    templateId: { type: Schema.Types.ObjectId, ref: 'Template', required: true },
    subject: { type: String, required: true },
    body: { type: String, required: true },
    resumePublicId: { type: String, required: true },
    resumeFileName: { type: String, required: true },
    status: { type: String, enum: SEND_STATUSES, required: true, default: 'queued' },
    attempts: { type: Number, default: 0, min: 0, max: MAX_SEND_ATTEMPTS },
    nextAttemptAt: { type: Date, required: true },
    lockedAt: { type: Date, default: null },
    lastError: { type: String, enum: [...SEND_ERROR_CODES, null], default: null },
    queuedAt: { type: Date, required: true },
    sentAt: { type: Date, default: null },
  },
  { timestamps: true },
);

sendSchema.index({ userId: 1, clientRequestId: 1 }, { unique: true });
sendSchema.index({ status: 1, nextAttemptAt: 1 });
sendSchema.index({ userId: 1, hrEmail: 1, queuedAt: -1 });
sendSchema.index({ userId: 1, queuedAt: -1 });

// Send documents are never deleted: the report is permanent.
export const Send = model<SendAttrs>('Send', sendSchema);
