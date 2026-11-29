import * as Crypto from 'expo-crypto';

export function newRequestId(): string {
  return Crypto.randomUUID();
}
