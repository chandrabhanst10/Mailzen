import * as SecureStore from 'expo-secure-store';

const OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
};

export const KEYS = {
  accessToken: 'mailzen.accessToken',
  refreshToken: 'mailzen.refreshToken',
  userEmail: 'mailzen.userEmail',
  faceIdLock: 'mailzen.faceIdLock',
} as const;

type Key = (typeof KEYS)[keyof typeof KEYS];

export function getItem(key: Key): Promise<string | null> {
  return SecureStore.getItemAsync(key, OPTIONS);
}

export function setItem(key: Key, value: string): Promise<void> {
  return SecureStore.setItemAsync(key, value, OPTIONS);
}

export function deleteItem(key: Key): Promise<void> {
  return SecureStore.deleteItemAsync(key, OPTIONS);
}
