import { Schema, model, type HydratedDocument } from 'mongoose';
import type { ResumeFile } from './Template.js';

export interface MailConnection {
  scriptUrlEnc: string;
  secretEnc: string;
  senderEmail: string;
  connectedAt: Date;
}

/** A pending "forgot password" code. Only a hash of the code is stored. */
export interface PasswordResetState {
  codeHash: string;
  expiresAt: Date;
  attempts: number;
  requestedAt: Date;
}

export interface UserAttrs {
  name: string;
  email: string;
  passwordHash: string;
  failedLoginCount: number;
  lockUntil: Date | null;
  mailConnection: MailConnection | null;
  /** The default resume PDF attached to every mail (a template may override it). */
  resume: ResumeFile | null;
  passwordReset: PasswordResetState | null;
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDoc = HydratedDocument<UserAttrs>;

const mailConnectionSchema = new Schema<MailConnection>(
  {
    scriptUrlEnc: { type: String, required: true },
    secretEnc: { type: String, required: true },
    senderEmail: { type: String, required: true },
    connectedAt: { type: Date, required: true },
  },
  { _id: false },
);

const userResumeSchema = new Schema<ResumeFile>(
  {
    publicId: { type: String, required: true },
    fileName: { type: String, required: true },
    bytes: { type: Number, required: true },
    uploadedAt: { type: Date, required: true },
  },
  { _id: false },
);

const passwordResetSchema = new Schema<PasswordResetState>(
  {
    codeHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    attempts: { type: Number, default: 0 },
    requestedAt: { type: Date, required: true },
  },
  { _id: false },
);

const userSchema = new Schema<UserAttrs>(
  {
    // The From name on every email this account sends.
    name: { type: String, trim: true, required: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    failedLoginCount: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    mailConnection: { type: mailConnectionSchema, default: null },
    resume: { type: userResumeSchema, default: null },
    passwordReset: { type: passwordResetSchema, default: null },
    tokenVersion: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const User = model<UserAttrs>('User', userSchema);
