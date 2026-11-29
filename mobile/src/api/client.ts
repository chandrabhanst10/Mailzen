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

type Body = { json: unknown } | { form: FormData } | undefined;

interface RequestOptions<S extends z.ZodType> {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: Body;
  query?: Record<string, string | number | undefined>;
  schema?: S;
  auth?: boolean;
}

function buildUrl(path: string, query?: Record<string, string | number | undefined>): string {
  const params = Object.entries(query ?? {})
    .filter((e): e is [string, string | number] => e[1] !== undefined && e[1] !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join('&');
  return `${API_URL}${path}${params ? `?${params}` : ''}`;
}

/** fetch with a 60 s timeout, one retry on network failure, and slow-request tracking. */
async function rawFetch(url: string, init: RequestInit): Promise<Response> {
  let slow = false;
  const timer = setTimeout(() => {
    slow = true;
    slowCount += 1;
    slowRequestStore.set(true);
  }, SLOW_AFTER_MS);
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        return await fetch(url, { ...init, signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
      } catch (err: unknown) {
        if (attempt >= 1) {
          const timedOut = err instanceof Error && err.name === 'TimeoutError';
          throw new ApiError(
            0,
            timedOut ? 'TIMEOUT' : 'NETWORK_ERROR',
            timedOut
              ? 'The server took too long to answer. Try again.'
              : 'Could not reach the server. Check your connection.',
          );
        }
      }
    }
  } finally {
    clearTimeout(timer);
    if (slow) {
      slowCount -= 1;
      if (slowCount === 0) slowRequestStore.set(false);
    }
  }
}

/** One shared refresh for all concurrent 401s. Resolves false if the session is over. */
function refreshSession(): Promise<boolean> {
  refreshInFlight ??= (async () => {
    try {
      const token = refreshToken;
      if (!token) return false;
      const res = await rawFetch(buildUrl('/v1/auth/refresh'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ refreshToken: token }),
      });
      if (!res.ok) return false;
      const parsed = tokensSchema.safeParse(await res.json());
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

async function toApiError(res: Response): Promise<ApiError> {
  let json: unknown = null;
  try {
    json = await res.json();
  } catch {
    // Not JSON (e.g. a proxy error page).
  }
  const parsed = errorBodySchema.safeParse(json);
  if (parsed.success) {
    const { code, message, ...details } = parsed.data.error;
    return new ApiError(res.status, code, message, details);
  }
  return new ApiError(
    res.status,
    'HTTP_ERROR',
    `The server answered with an error (${res.status}).`,
  );
}

export async function apiRequest<S extends z.ZodType = z.ZodUnknown>(
  path: string,
  opts: RequestOptions<S> = {},
): Promise<z.infer<S>> {
  const { method = 'GET', body, query, schema, auth = true } = opts;
  if (!API_URL) throw new ApiError(0, 'CONFIG', 'EXPO_PUBLIC_API_URL is not set in mobile/.env.');

  const send = (): Promise<Response> => {
    const headers: Record<string, string> = { Accept: 'application/json' };
    let payload: BodyInit | undefined;
    if (body && 'json' in body) {
      headers['Content-Type'] = 'application/json';
      payload = JSON.stringify(body.json);
    } else if (body && 'form' in body) {
      payload = body.form;
    }
    if (auth && accessToken) headers.Authorization = `Bearer ${accessToken}`;
    return rawFetch(buildUrl(path, query), { method, headers, body: payload });
  };

  let res = await send();
  if (res.status === 401 && auth) {
    if (await refreshSession()) {
      res = await send();
    } else {
      await clearTokens();
      sessionEndedStore.set(sessionEndedStore.get() + 1);
      throw await toApiError(res);
    }
  }
  if (!res.ok) throw await toApiError(res);
  if (res.status === 204) return undefined as z.infer<S>;
  const json: unknown = await res.json();
  if (!schema) return json as z.infer<S>;
  const parsed = schema.safeParse(json);
  if (!parsed.success) {
    throw new ApiError(res.status, 'BAD_RESPONSE', 'The server sent an unexpected response.');
  }
  return parsed.data;
}
