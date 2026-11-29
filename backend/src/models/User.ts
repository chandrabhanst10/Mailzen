import { Schema, model, type HydratedDocument, type Types } from 'mongoose';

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
  passwordReset: PasswordResetState | null;
  tokenVersion: number;
  createdAt: Date;
  updatedAt: Date;
}

export type UserDoc = HydratedDocument<UserAttrs>;
export type UserId = Types.ObjectId;

const mailConnectionSchema = new Schema<MailConnection>(
  {
    scriptUrlEnc: { type: String, required: true },
    secretEnc: { type: String, required: true },
    senderEmail: { type: String, required: true },
    connectedAt: { type: Date, required: true },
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
    // Accounts created by `npm run seed-user` have no name; the env SENDER_NAME is used then.
    name: { type: String, trim: true, default: '' },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    failedLoginCount: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    mailConnection: { type: mailConnectionSchema, default: null },
    passwordReset: { type: passwordResetSchema, default: null },
    tokenVersion: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const User = model<UserAttrs>('User', userSchema);
