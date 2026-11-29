export type RelayErrorCode =
  | 'RELAY_TIMEOUT'
  | 'RELAY_BAD_SECRET'
  | 'RELAY_UNREACHABLE'
  | 'QUOTA_EXCEEDED'
  | 'ATTACHMENT_FETCH_FAILED'
  | 'UNKNOWN';

export class RelayError extends Error {
  readonly code: RelayErrorCode;
  constructor(code: RelayErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'RelayError';
    this.code = code;
  }
}

export interface RelayConfig {
  url: string;
  secret: string;
}

export interface RelaySendPayload {
  to: string;
  subject: string;
  body: string;
  /** Optional: account emails (like reset codes) have no attachment. */
  attachmentUrl?: string;
  attachmentName?: string;
  /** From name. Empty = Gmail uses the account's own name. */
  senderName: string;
}

/** The Google Apps Script relay (§7). A fake is injected in tests. */
export interface MailRelay {
  ping(config: RelayConfig): Promise<{ senderEmail: string }>;
  quota(config: RelayConfig): Promise<number>;
  send(config: RelayConfig, payload: RelaySendPayload): Promise<void>;
}

export const RELAY_TIMEOUT_MS = 30_000;
export const SCRIPT_URL_PREFIX = 'https://script.google.com/macros/s/';

export function isValidScriptUrl(url: string): boolean {
  return url.startsWith(SCRIPT_URL_PREFIX) && url.endsWith('/exec') && !/\s/.test(url);
}

function mapRelayCode(code: unknown): RelayErrorCode {
  switch (code) {
    case 'BAD_SECRET':
      return 'RELAY_BAD_SECRET';
    case 'QUOTA_EXCEEDED':
      return 'QUOTA_EXCEEDED';
    case 'ATTACHMENT_FETCH_FAILED':
      return 'ATTACHMENT_FETCH_FAILED';
    default:
      return 'UNKNOWN';
  }
}

type FetchFn = typeof fetch;

export function createHttpRelay(
  fetchFn: FetchFn = fetch,
  timeoutMs: number = RELAY_TIMEOUT_MS,
): MailRelay {
  async function call(
    config: RelayConfig,
    body: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    let res: Response;
    try {
      // Apps Script answers /exec with a 302 to a googleusercontent URL; fetch follows it.
      res = await fetchFn(config.url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...body, secret: config.secret }),
        redirect: 'follow',
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch (err: unknown) {
      if (err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError')) {
        throw new RelayError('RELAY_TIMEOUT', 'The mail relay did not answer in time.');
      }
      throw new RelayError('RELAY_UNREACHABLE', 'Could not reach the mail relay.');
    }
    if (!res.ok) {
      throw new RelayError('RELAY_UNREACHABLE', `The mail relay answered HTTP ${res.status}.`);
    }
    let json: unknown;
    try {
      json = await res.json();
    } catch {
      // Usually an HTML sign-in page: the web app is not deployed with access "Anyone".
      throw new RelayError('RELAY_UNREACHABLE', 'The mail relay did not answer with JSON.');
    }
    if (typeof json !== 'object' || json === null) {
      throw new RelayError('RELAY_UNREACHABLE', 'The mail relay answered with an unexpected body.');
    }
    const data = json as Record<string, unknown>;
    if (data.ok !== true) throw new RelayError(mapRelayCode(data.code));
    return data;
  }

  return {
    async ping(config) {
      const data = await call(config, { action: 'ping' });
      const senderEmail = data.senderEmail;
      if (typeof senderEmail !== 'string' || senderEmail === '') {
        throw new RelayError('UNKNOWN', 'The mail relay did not report a sender email.');
      }
      return { senderEmail };
    },
    async quota(config) {
      const data = await call(config, { action: 'quota' });
      const remaining = data.remaining;
      if (typeof remaining !== 'number' || !Number.isFinite(remaining)) {
        throw new RelayError('UNKNOWN', 'The mail relay did not report a quota.');
      }
      return remaining;
    },
    async send(config, payload) {
      await call(config, { action: 'send', ...payload });
    },
  };
}
