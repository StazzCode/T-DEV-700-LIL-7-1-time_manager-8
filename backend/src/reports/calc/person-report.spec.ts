import { personReport } from './person-report.js';

// January 2026: Paris is at UTC+1. 2026-01-05 is a Monday (2026-W02).
const now = new Date('2026-01-20T12:00:00Z'); // Tuesday of 2026-W04
const day = (date: string, from = '08', to = '15', verified = false) => ({
  clockIn: new Date(`${date}T${from}:00:00Z`),
  clockOut: new Date(`${date}T${to}:00:00Z`),
  verified,
});
const week = (monday: number) =>
  [0, 1, 2, 3, 4].map((i) =>
    day(`2026-01-${String(monday + i).padStart(2, '0')}`),
  );
const report = (
  entries: Parameters<typeof personReport>[0]['entries'],
  from: string,
  to: string,
  since = '2025-01-01',
) =>
  personReport({
    entries,
    schedule: [],
    weeklyHours: 35,
    since,
    from,
    to,
    now,
  });

describe('personReport', () => {
  it('lists every day of the period, zero included', () => {
    const r = report([day('2026-01-05')], '2026-01-04', '2026-01-06');
    expect(r.daily).toEqual([
      { date: '2026-01-04', minutes: 0 },
      { date: '2026-01-05', minutes: 420 },
      { date: '2026-01-06', minutes: 0 },
    ]);
    expect(r.totalMinutes).toBe(420);
  });

  it('counts whole weeks in `weekly`, even when the period cuts them', () => {
    const r = report(week(5), '2026-01-08', '2026-01-09');
    expect(r.totalMinutes).toBe(2 * 420);
    expect(r.weekly).toEqual([
      {
        week: '2026-W02',
        minutes: 2100,
        contractGapMinutes: 0,
        complete: true,
      },
    ]);
  });

  it('sums the contract gap over finished weeks only', () => {
    const entries = [
      ...week(5),
      day('2026-01-10', '08', '10'),
      day('2026-01-19'),
    ];
    const r = report(entries, '2026-01-05', '2026-01-25');
    expect(
      r.weekly.map((w) => [w.week, w.contractGapMinutes, w.complete]),
    ).toEqual([
      ['2026-W02', 120, true],
      ['2026-W03', -2100, true],
      ['2026-W04', 420 - 2100, false],
    ]);
    expect(r.contractGapMinutes).toBe(120 - 2100);
  });

  it('has no contract gap while no week is finished', () => {
    expect(
      report([], '2026-01-19', '2026-01-25').contractGapMinutes,
    ).toBeNull();
  });

  it('compares to the contract from the first full week of the person', () => {
    const gaps = (since: string) => {
      const r = report([], '2026-01-05', '2026-01-18', since);
      return [...r.weekly, r].map((w) => w.contractGapMinutes);
    };
    expect(gaps('2026-01-05')).toEqual([-2100, -2100, -4200]);
    // Arrived on a Tuesday: that week is not a full one.
    expect(gaps('2026-01-06')).toEqual([null, -2100, -2100]);
    expect(gaps('2026-01-19')).toEqual([null, null, null]);
  });

  it('counts a long session only once confirmed (R-07)', () => {
    const long = (verified: boolean) =>
      report(
        [day('2026-01-06', '06', '19', verified)],
        '2026-01-06',
        '2026-01-06',
      );
    expect(long(false)).toMatchObject({ totalMinutes: 0, suspiciousCount: 1 });
    expect(long(true)).toMatchObject({ totalMinutes: 780, suspiciousCount: 0 });
  });

  it('reports a short rest before the first day of the period', () => {
    const entries = [
      day('2026-01-06', '13', '22'),
      day('2026-01-07', '06', '10'),
    ];
    expect(report(entries, '2026-01-07', '2026-01-07').alerts).toEqual([
      { rule: 'daily_rest', period: '2026-01-07', minutes: 480 },
    ]);
    // The same alert does not belong to the day before.
    expect(report(entries, '2026-01-06', '2026-01-06').alerts).toEqual([]);
  });

  it('measures punctuality on the days of the period', () => {
    const entries = [day('2026-01-05', '08'), day('2026-01-06', '09')];
    expect(report(entries, '2026-01-05', '2026-01-06').punctuality).toEqual({
      onTime: 1,
      worked: 2,
    });
    expect(report(entries, '2026-01-06', '2026-01-06').punctuality).toEqual({
      onTime: 0,
      worked: 1,
    });
  });
});
