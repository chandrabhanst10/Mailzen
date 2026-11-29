import {
  AxiosError,
  create,
  type AxiosInstance,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from 'axios';
import { z } from 'zod';
import { ApiError } from './errors';
import { createStore } from '@/lib/store';
import { deleteItem, getItem, KEYS, setItem } from '@/lib/secureStore';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');

const REQUEST_TIMEOUT_MS = 60_000;
const SLOW_AFTER_MS = 3_000;

/** True while any request has been running for more than 3 s (Render cold start). */
export const slowRequestStore = createStore(false);
/** Bumped when the session ends (refresh failed); the auth provider signs out. */
export const sessionEndedStore = createStore(0);

// Our own per-request flags, carried on the axios config.
declare module 'axios' {
  interface AxiosRequestConfig {
    /** Do not send the access token and do not refresh on 401 (sign-in, sign-up, reset). */
    skipAuth?: boolean;
    /** Set after the one retry following a token refresh. */
    _authRetried?: boolean;
    /** Set after the one retry following a network failure. */
    _networkRetried?: boolean;
    /** Timer for the "server is waking up" banner. */
    _slowTimer?: ReturnType<typeof setTimeout>;
    _slowShown?: boolean;
  }
}

let accessToken: string | null = null;
let refreshToken: string | null = null;
let refreshInFlight: Promise<boolean> | null = null;
let slowCount = 0;

export async function loadTokens(): Promise<boolean> {
  [accessToken, refreshToken] = await Promise.all([
    getItem(KEYS.accessToken),
    getItem(KEYS.refreshToken),
  ]);
  return refreshToken !== null;
}

export async function saveTokens(access: string, refresh: string): Promise<void> {
  accessToken = access;
  refreshToken = refresh;
  await Promise.all([setItem(KEYS.accessToken, access), setItem(KEYS.refreshToken, refresh)]);
}

export async function clearTokens(): Promise<void> {
  accessToken = null;
  refreshToken = null;
  await Promise.all([deleteItem(KEYS.accessToken), deleteItem(KEYS.refreshToken)]);
}

export function currentRefreshToken(): string | null {
  return refreshToken;
}

const errorBodySchema = z.object({
  error: z.looseObject({ code: z.string(), message: z.string() }),
});

const tokensSchema = z.object({ accessToken: z.string(), refreshToken: z.string() });

// ---------- slow-request banner ----------

function startSlowTimer(config: InternalAxiosRequestConfig): void {
  config._slowTimer = setTimeout(() => {
    config._slowShown = true;
    slowCount += 1;
    slowRequestStore.set(true);
  }, SLOW_AFTER_MS);
}

function stopSlowTimer(config: InternalAxiosRequestConfig | undefined): void {
  if (!config) return;
  clearTimeout(config._slowTimer);
  if (config._slowShown) {
    config._slowShown = false;
    slowCount -= 1;
    if (slowCount === 0) slowRequestStore.set(false);
  }
}

// ---------- the axios instance ----------

/** The one HTTP client of the app. Every API call goes through it. */
export const api: AxiosInstance = create({
  baseURL: API_URL,
  timeout: REQUEST_TIMEOUT_MS,
  headers: { Accept: 'application/json' },
});

/** A bare instance for the refresh call itself, so it never triggers the 401 handling. */
const refreshClient: AxiosInstance = create({
  baseURL: API_URL,
  timeout: REQUEST_TIMEOUT_MS,
  headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  if (!API_URL) {
    throw new ApiError(0, 'CONFIG', 'EXPO_PUBLIC_API_URL is not set in mobile/.env.');
  }
  if (!config.skipAuth && accessToken) {
    config.headers.set('Authorization', `Bearer ${accessToken}`);
  }
  startSlowTimer(config);
  return config;
});

/** One shared refresh for all concurrent 401s. Resolves false if the session is over. */
function refreshSession(): Promise<boolean> {
  refreshInFlight ??= (async () => {
    try {
      const token = refreshToken;
      if (!token) return false;
      const res = await refreshClient.post<unknown>('/v1/auth/refresh', { refreshToken: token });
      const parsed = tokensSchema.safeParse(res.data);
      if (!parsed.success) return false;
      await saveTokens(parsed.data.accessToken, parsed.data.refreshToken);
      return true;
    } catch {
      return false;
    } finally {
      refreshInFlight = null;
    }
  })();
  return refreshInFlight;
}

function toApiError(err: unknown): ApiError {
  if (err instanceof ApiError) return err;
  if (!(err instanceof AxiosError)) {
    return new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server. Check your connection.');
  }
  if (!err.response) {
    const timedOut = err.code === AxiosError.ECONNABORTED || err.code === AxiosError.ETIMEDOUT;
    return timedOut
      ? new ApiError(0, 'TIMEOUT', 'The server took too long to answer. Try again.')
      : new ApiError(0, 'NETWORK_ERROR', 'Could not reach the server. Check your connection.');
  }
  const { status, data } = err.response;
  const parsed = errorBodySchema.safeParse(data);
  if (parsed.success) {
    const { code, message, ...details } = parsed.data.error;
    return new ApiError(status, code, message, details);
  }
  return new ApiError(status, 'HTTP_ERROR', `The server answered with an error (${status}).`);
}

api.interceptors.response.use(
  (res) => {
    stopSlowTimer(res.config);
    return res;
  },
  async (err: unknown) => {
    const config = err instanceof AxiosError ? err.config : undefined;
    stopSlowTimer(config);
    if (!(err instanceof AxiosError) || !config) throw toApiError(err);

    // No answer at all (offline, DNS, timeout): try once more.
    if (!err.response && !config._networkRetried) {
      config._networkRetried = true;
      return api.request(config);
    }

    // Expired or revoked access token: refresh once (shared), then replay the request.
    if (err.response?.status === 401 && !config.skipAuth && !config._authRetried) {
      config._authRetried = true;
      // The request interceptor overwrites the Authorization header with the new token.
      if (await refreshSession()) return api.request(config);
      await clearTokens();
      sessionEndedStore.set(sessionEndedStore.get() + 1);
    }
    throw toApiError(err);
  },
);

// ---------- typed helper used by the hooks ----------

type Body = { json: unknown } | { form: FormData } | undefined;

interface RequestOptions<S extends z.ZodType> {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: Body;
  query?: Record<string, string | number | undefined>;
  /** Validates the response; a mismatch becomes BAD_RESPONSE. */
  schema?: S;
  /** false = no access token, no refresh (sign-in, sign-up, password reset). */
  auth?: boolean;
}

/** Calls the API through the axios instance and validates the answer with zod. */
export async function apiRequest<S extends z.ZodType = z.ZodUnknown>(
  path: string,
  opts: RequestOptions<S> = {},
): Promise<z.infer<S>> {
  const { method = 'GET', body, query, schema, auth = true } = opts;
  const params = Object.fromEntries(
    Object.entries(query ?? {}).filter(([, v]) => v !== undefined && v !== ''),
  );
  let res: AxiosResponse<unknown>;
  try {
    res = await api.request<unknown>({
      url: path,
      method,
      params,
      skipAuth: !auth,
      // FormData: axios leaves Content-Type to the platform, which adds the multipart boundary.
      data: body ? ('json' in body ? body.json : body.form) : undefined,
    });
  } catch (err: unknown) {
    throw toApiError(err);
  }
  if (res.status === 204) return undefined as z.infer<S>;
  if (!schema) return res.data as z.infer<S>;
  const parsed = schema.safeParse(res.data);
  if (!parsed.success) {
    throw new ApiError(res.status, 'BAD_RESPONSE', 'The server sent an unexpected response.');
  }
  return parsed.data;
}
