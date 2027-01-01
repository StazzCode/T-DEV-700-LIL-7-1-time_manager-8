import { isSuspicious } from '../reports/calc/time-calc.js';

const MINUTE = 60_000;

export interface EntryRow {
  id: string;
  clockIn: string;
  clockOut: string | null;
  source: string;
  verified: boolean;
}

// Database row to the shape the pure calculations expect.
export const parse = (
  row: Pick<EntryRow, 'clockIn' | 'clockOut' | 'verified'>,
) => ({
  clockIn: new Date(row.clockIn),
  clockOut: row.clockOut ? new Date(row.clockOut) : null,
  verified: row.verified,
});

export function toApi(row: EntryRow, now: Date) {
  const entry = parse(row);
  const { clockIn, clockOut } = entry;
  return {
    id: row.id,
    clockIn: clockIn.toISOString(),
    clockOut: clockOut?.toISOString() ?? null,
    source: row.source,
    durationMinutes: clockOut
      ? Math.round((clockOut.getTime() - clockIn.getTime()) / MINUTE)
      : null,
    suspicious: isSuspicious(entry, now),
    verified: row.verified,
  };
}
