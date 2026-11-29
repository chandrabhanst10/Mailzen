import type { LoginEvent } from '@/api/schemas';

export interface HistoryRow {
  id: string;
  at: string;
  deviceName: string;
  success: boolean;
  /** Number of failed attempts merged into this row (consecutive, same device). */
  failures: number;
  locked: boolean;
  thisDevice: boolean;
}

/**
 * Newest-first events → display rows. Consecutive failures from the same device
 * become one row ("3 wrong passwords"). The newest successful sign-in from this
 * device name is marked "This device".
 */
export function toHistoryRows(events: LoginEvent[], deviceName: string): HistoryRow[] {
  const rows: HistoryRow[] = [];
  let markedThisDevice = false;
  for (const e of events) {
    const prev = rows.at(-1);
    if (!e.success && prev && !prev.success && prev.deviceName === e.deviceName) {
      prev.failures += 1;
      prev.locked ||= e.reason === 'locked';
      continue;
    }
    const thisDevice = e.success && !markedThisDevice && e.deviceName === deviceName;
    if (thisDevice) markedThisDevice = true;
    rows.push({
      id: e.id,
      at: e.at,
      deviceName: e.deviceName,
      success: e.success,
      failures: e.success ? 0 : 1,
      locked: e.reason === 'locked',
      thisDevice,
    });
  }
  return rows;
}
