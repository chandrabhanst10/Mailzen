import { pino, type Logger } from 'pino';

/** Field names whose values must never reach the logs. */
const SECRET_KEYS = [
  'authorization',
  'password',
  'currentPassword',
  'newPassword',
  'refreshToken',
  'accessToken',
  'secret',
  'scriptUrl',
  'cookie',
];

export const redactPaths: string[] = [
  'req.headers.authorization',
  'req.headers.cookie',
  ...SECRET_KEYS.flatMap((k) => [k, `*.${k}`, `*.*.${k}`]),
];

export function createLogger(level: string): Logger {
  return pino({
    level,
    redact: { paths: redactPaths, censor: '[REDACTED]' },
  });
}

export const logger: Logger = createLogger(
  process.env.NODE_ENV === 'test' ? 'silent' : (process.env.LOG_LEVEL ?? 'info'),
);
