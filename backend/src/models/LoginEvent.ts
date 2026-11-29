import { Schema, model, type Types } from 'mongoose';

export const LOGIN_REASONS = ['ok', 'bad_password', 'locked', 'unknown_user'] as const;
export type LoginReason = (typeof LOGIN_REASONS)[number];

export interface LoginEventAttrs {
  userId: Types.ObjectId | null;
  email: string;
  success: boolean;
  reason: LoginReason;
  deviceName: string;
  ip: string;
  at: Date;
  createdAt: Date;
  updatedAt: Date;
}

const loginEventSchema = new Schema<LoginEventAttrs>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    email: { type: String, required: true },
    success: { type: Boolean, required: true },
    reason: { type: String, enum: LOGIN_REASONS, required: true },
    deviceName: { type: String, required: true },
    ip: { type: String, required: true },
    at: { type: Date, required: true },
  },
  { timestamps: true },
);

loginEventSchema.index({ userId: 1, at: -1 });

export const LoginEvent = model<LoginEventAttrs>('LoginEvent', loginEventSchema);
