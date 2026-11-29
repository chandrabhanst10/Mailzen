export type ErrorCode =
  | 'VALIDATION_ERROR'
  | 'BAD_JSON'
  | 'PAYLOAD_TOO_LARGE'
  | 'NOT_FOUND'
  | 'RATE_LIMITED'
  | 'INTERNAL_ERROR'
  | 'UNAUTHORIZED'
  | 'TOKEN_EXPIRED'
  | 'TOKEN_REUSED'
  | 'INVALID_CREDENTIALS'
  | 'ACCOUNT_LOCKED'
  | 'INVALID_REFRESH_TOKEN'
  | 'WEAK_PASSWORD'
  | 'EMAIL_TAKEN'
  | 'REGISTRATION_CLOSED'
  | 'RESET_UNAVAILABLE'
  | 'INVALID_RESET_CODE'
  | 'DESIGNATION_EXISTS'
  | 'DESIGNATION_NOT_FOUND'
  | 'DESIGNATION_HAS_TEMPLATE'
  | 'TEMPLATE_NOT_FOUND'
  | 'TEMPLATE_EXISTS'
  | 'RESUME_REQUIRED'
  | 'RESUME_INVALID'
  | 'MAIL_RELAY_UNREACHABLE'
  | 'MAIL_RELAY_BAD_SECRET'
  | 'MAIL_NOT_CONNECTED'
  | 'NO_TEMPLATE'
  | 'UNKNOWN_PLACEHOLDER'
  | 'UNFILLED_PLACEHOLDER'
  | 'DAILY_LIMIT_REACHED'
  | 'SEND_NOT_FOUND'
  | 'SEND_NOT_FAILED'
  | 'SERVICE_UNAVAILABLE';

export class AppError extends Error {
  readonly status: number;
  readonly code: ErrorCode;
  readonly details: Record<string, unknown> | undefined;

  constructor(status: number, code: ErrorCode, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'AppError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}

export const notFound = (what = 'Resource'): AppError =>
  new AppError(404, 'NOT_FOUND', `${what} not found`);
