import { Schema, model, type HydratedDocument, type Types } from 'mongoose';

export interface MailConnection {
  scriptUrlEnc: string;
  secretEnc: string;
  senderEmail: string;
  connectedAt: Date;
}

export interface UserAttrs {
  email: string;
  passwordHash: string;
  failedLoginCount: number;
  lockUntil: Date | null;
  mailConnection: MailConnection | null;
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

const userSchema = new Schema<UserAttrs>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    failedLoginCount: { type: Number, default: 0 },
    lockUntil: { type: Date, default: null },
    mailConnection: { type: mailConnectionSchema, default: null },
    tokenVersion: { type: Number, default: 0 },
  },
  { timestamps: true },
);

export const User = model<UserAttrs>('User', userSchema);
