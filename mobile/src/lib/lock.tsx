import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';
import { authenticate, type UnlockMode } from './biometrics';
import { getItem, KEYS, setItem } from './secureStore';

const RELOCK_AFTER_MS = 60_000;

interface LockApi {
  ready: boolean;
  locked: boolean;
  enabled: boolean;
  unlock: (mode: UnlockMode) => Promise<boolean>;
  setEnabled: (on: boolean) => Promise<void>;
}

const LockContext = createContext<LockApi | null>(null);

/**
 * App lock: shown on cold start and after more than 60 s in the background,
 * when "Face ID lock" is on (the default). The setting lives in SecureStore.
 */
export function LockProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [enabled, setEnabledState] = useState(true);
  const [locked, setLocked] = useState(false);
  const backgroundAt = useRef<number | null>(null);

  useEffect(() => {
    void (async () => {
      const stored = await getItem(KEYS.faceIdLock);
      const on = stored !== 'off';
      setEnabledState(on);
      setLocked(on); // cold start
      setReady(true);
    })();
  }, []);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        backgroundAt.current = Date.now();
      } else if (state === 'active') {
        const since = backgroundAt.current;
        backgroundAt.current = null;
        if (enabled && since !== null && Date.now() - since > RELOCK_AFTER_MS) setLocked(true);
      }
    });
    return () => sub.remove();
  }, [enabled]);

  const unlock = useCallback(async (mode: UnlockMode) => {
    const ok = await authenticate(mode);
    if (ok) setLocked(false);
    return ok;
  }, []);

  const setEnabled = useCallback(async (on: boolean) => {
    await setItem(KEYS.faceIdLock, on ? 'on' : 'off');
    setEnabledState(on);
    if (!on) setLocked(false);
  }, []);

  const api = useMemo(
    () => ({ ready, locked, enabled, unlock, setEnabled }),
    [ready, locked, enabled, unlock, setEnabled],
  );
  return <LockContext.Provider value={api}>{children}</LockContext.Provider>;
}

export function useLock(): LockApi {
  const ctx = useContext(LockContext);
  if (!ctx) throw new Error('useLock must be used inside LockProvider');
  return ctx;
}
