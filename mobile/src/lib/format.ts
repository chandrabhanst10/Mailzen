export const TIME_ZONE = 'Asia/Kolkata';

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function istDayKey(d: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

export function formatTimeIST(d: Date): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(d);
}

/** "Today, 6:42 AM", "Yesterday, 9:10 PM" or "27 Nov, 9:10 PM" (always IST). */
export function formatDateTimeIST(iso: string, now: Date = new Date()): string {
  const d = new Date(iso);
  const day = istDayKey(d);
  const time = formatTimeIST(d);
  if (day === istDayKey(now)) return `Today, ${time}`;
  if (day === istDayKey(new Date(now.getTime() - 86_400_000))) return `Yesterday, ${time}`;
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'short',
    ...(istDayKey(d).slice(0, 4) === istDayKey(now).slice(0, 4) ? {} : { year: 'numeric' }),
  }).format(d);
  return `${date}, ${time}`;
}

/** "Sunday, 29 Nov" in IST. */
export function formatLongDateIST(d: Date = new Date()): string {
  const weekday = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, weekday: 'long' }).format(
    d,
  );
  const date = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'short',
  }).format(d);
  return `${weekday}, ${date}`;
}

/** "27 Nov 2026" in IST. */
export function formatDateIST(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}
