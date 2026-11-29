import * as LocalAuthentication from 'expo-local-authentication';

export type UnlockMode = 'biometric' | 'passcode';

/**
 * Face ID (or the device passcode). In Expo Go on iOS, Face ID is not available to
 * third-party projects, so iOS falls back to the device passcode automatically.
 */
export async function authenticate(mode: UnlockMode): Promise<boolean> {
  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: mode === 'biometric' ? 'Unlock Job Mailer' : 'Enter your passcode',
    cancelLabel: 'Cancel',
    disableDeviceFallback: false,
    fallbackLabel: 'Use passcode',
  });
  return result.success;
}

export async function canUseDeviceAuth(): Promise<boolean> {
  const level = await LocalAuthentication.getEnrolledLevelAsync();
  return level !== LocalAuthentication.SecurityLevel.NONE;
}
