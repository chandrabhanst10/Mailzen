import type { Types } from 'mongoose';
import { User, type UserDoc } from '../models/User.js';
import { decrypt, encrypt } from './crypto.js';
import { isValidScriptUrl, RelayError, type MailRelay, type RelayConfig } from './mailRelay.js';
import { AppError } from '../utils/errors.js';

/** Pings the relay; on success stores the URL and secret encrypted. */
export async function connectRelay(
  userId: Types.ObjectId,
  config: RelayConfig,
  relay: MailRelay,
  encryptionKey: string,
): Promise<{ senderEmail: string; connectedAt: Date }> {
  if (!isValidScriptUrl(config.url)) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'scriptUrl: must start with https://script.google.com/macros/s/ and end with /exec',
    );
  }
  let senderEmail: string;
  try {
    ({ senderEmail } = await relay.ping(config));
  } catch (err: unknown) {
    if (err instanceof RelayError && err.code === 'RELAY_BAD_SECRET') {
      throw new AppError(
        400,
        'MAIL_RELAY_BAD_SECRET',
        'The relay rejected the secret. Check RELAY_SECRET in Script Properties.',
      );
    }
    throw new AppError(
      502,
      'MAIL_RELAY_UNREACHABLE',
      'Could not reach the Apps Script web app. Check the URL and that access is set to "Anyone".',
    );
  }
  const connectedAt = new Date();
  await User.updateOne(
    { _id: userId },
    {
      $set: {
        mailConnection: {
          scriptUrlEnc: encrypt(config.url, encryptionKey),
          secretEnc: encrypt(config.secret, encryptionKey),
          senderEmail,
          connectedAt,
        },
      },
    },
  );
  return { senderEmail, connectedAt };
}

/** Decrypted relay config, or null when not connected. */
export function relayConfigOf(user: UserDoc, encryptionKey: string): RelayConfig | null {
  const mc = user.mailConnection;
  if (!mc) return null;
  return {
    url: decrypt(mc.scriptUrlEnc, encryptionKey),
    secret: decrypt(mc.secretEnc, encryptionKey),
  };
}
