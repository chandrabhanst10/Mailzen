import { useNetInfo } from '@react-native-community/netinfo';

/** True only when NetInfo is sure there is no connection (null = unknown = online). */
export function useIsOffline(): boolean {
  const state = useNetInfo();
  return state.isConnected === false || state.isInternetReachable === false;
}
