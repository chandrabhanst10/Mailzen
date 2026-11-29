import { Schema, model, type HydratedDocument, type Types } from 'mongoose';

/**
 * Why a session ended. Only a `rotated` token that comes back is a theft signal;
 * a token that was signed out or ended by a password change is just expired.
 */
export const REVOKE_REASONS = ['rotated', 'logout', 'reuse'] as const;
export type RevokeReason = (typeof REVOKE_REASONS)[number];

export interface SessionAttrs {
  userId: Types.ObjectId;
  deviceName: string;
  familyId: string;
  refreshTokenHash: string;
  expiresAt: Date;
  lastUsedAt: Date;
  revokedAt: Date | null;
  revokedReason: RevokeReason | null;
  createdAt: Date;
  updatedAt: Date;
}

export type SessionDoc = HydratedDocument<SessionAttrs>;

const sessionSchema = new Schema<SessionAttrs>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    deviceName: { type: String, required: true },
    familyId: { type: String, required: true, index: true },
    refreshTokenHash: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    lastUsedAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    revokedReason: { type: String, enum: REVOKE_REASONS, default: null },
  },
  { timestamps: true },
);

sessionSchema.index({ refreshTokenHash: 1 }, { unique: true });
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session = model<SessionAttrs>('Session', sessionSchema);
