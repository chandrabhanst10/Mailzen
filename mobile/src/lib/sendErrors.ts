/** Human text for a failed send's lastError code. */
export function describeSendError(code: string | null): string {
  switch (code) {
    case 'RELAY_TIMEOUT':
      return 'Mail relay timed out';
    case 'RELAY_BAD_SECRET':
      return 'Relay secret rejected';
    case 'QUOTA_EXCEEDED':
      return "Gmail's daily quota is used up";
    case 'ATTACHMENT_FETCH_FAILED':
      return 'Resume could not be attached';
    case 'MAIL_NOT_CONNECTED':
      return 'Gmail is not connected';
    default:
      return 'Unknown error';
  }
}
