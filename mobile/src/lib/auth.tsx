import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import * as Device from 'expo-device';
import { useQueryClient } from '@tanstack/react-query';
import {
  apiRequest,
  clearTokens,
  currentRefreshToken,
  loadTokens,
  saveTokens,
  sessionEndedStore,
} from '@/api/client';
import { loginResponse, type AuthUser } from '@/api/schemas';
import { deleteItem, getItem, KEYS, setItem } from './secureStore';

type Status = 'loading' | 'signedOut' | 'signedIn';

interface AuthApi {
  status: Status;
  email: string | null;
  signIn: (email: string, password: string) => Promise<void>;
  /** Creates the account and signs in. */
  register: (name: string, email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
  /** After change-password / logout-all: the server already ended every session. */
  endLocalSession: () => Promise<void>;
}

const AuthContext = createContext<AuthApi | null>(null);

export const DEVICE_NAME = `${Device.modelName ?? 'iPhone'} · Expo Go`;

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<Status>('loading');
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const hasSession = await loadTokens();
      setEmail(await getItem(KEYS.userEmail));
      setStatus(hasSession ? 'signedIn' : 'signedOut');
    })();
  }, []);

  const endLocalSession = useCallback(async () => {
    await clearTokens();
    await deleteItem(KEYS.userEmail);
    queryClient.clear();
    setEmail(null);
    setStatus('signedOut');
  }, [queryClient]);

  // The API client could not refresh the session: go back to the login screen.
  useEffect(
    () =>
      sessionEndedStore.subscribe(() => {
        void endLocalSession();
      }),
    [endLocalSession],
  );

  const startSession = useCallback(
    async (res: { accessToken: string; refreshToken: string; user: AuthUser }) => {
      await saveTokens(res.accessToken, res.refreshToken);
      await setItem(KEYS.userEmail, res.user.email);
      queryClient.setQueryData(['me'], res.user);
      setEmail(res.user.email);
      setStatus('signedIn');
    },
    [queryClient],
  );

  const signIn = useCallback(
    async (rawEmail: string, password: string) => {
      const res = await apiRequest('/v1/auth/login', {
        method: 'POST',
        auth: false,
        body: { json: { email: rawEmail.trim(), password, deviceName: DEVICE_NAME } },
        schema: loginResponse,
      });
      await startSession(res);
    },
    [startSession],
  );

  const register = useCallback(
    async (name: string, rawEmail: string, password: string) => {
      const res = await apiRequest('/v1/auth/register', {
        method: 'POST',
        auth: false,
        body: {
          json: { name: name.trim(), email: rawEmail.trim(), password, deviceName: DEVICE_NAME },
        },
        schema: loginResponse,
      });
      await startSession(res);
    },
    [startSession],
  );

  const signOut = useCallback(async () => {
    const refreshToken = currentRefreshToken();
    if (refreshToken) {
      try {
        await apiRequest('/v1/auth/logout', { method: 'POST', body: { json: { refreshToken } } });
      } catch {
        // Signing out locally still works when the server is unreachable.
      }
    }
    await endLocalSession();
  }, [endLocalSession]);

  const api = useMemo(
    () => ({ status, email, signIn, register, signOut, endLocalSession }),
    [status, email, signIn, register, signOut, endLocalSession],
  );
  return <AuthContext.Provider value={api}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthApi {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
