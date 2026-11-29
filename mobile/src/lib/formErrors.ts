import type { FieldPath, FieldValues, UseFormSetError } from 'react-hook-form';
import { isApiError } from '@/api/errors';

/**
 * Puts a server error on the form field it belongs to (e.g. EMAIL_TAKEN → email).
 * Returns false when the code is not mapped, so the caller can show a banner or toast.
 */
export function setServerFieldError<T extends FieldValues>(
  err: unknown,
  setError: UseFormSetError<T>,
  map: Partial<Record<string, FieldPath<T>>>,
): boolean {
  if (!isApiError(err)) return false;
  const field = map[err.code];
  if (!field) return false;
  setError(field, { type: 'server', message: err.message }, { shouldFocus: true });
  return true;
}
