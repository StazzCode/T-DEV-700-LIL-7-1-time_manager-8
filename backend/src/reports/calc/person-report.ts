import {
  addDays,
  COMPANY_TZ,
  complianceAlerts,
  contractGapMinutes,
  dailyMinutes,
  daysBetween,
  isoWeek,
  isoWeekday,
  isSuspicious,
  localDate,
  punctuality,
  weeklyMinutes,
  type ScheduleSlot,
  type TimeEntry,
} from './time-calc.js';

export interface PersonReportInput {
  // Entries of the whole ISO weeks touched by the period, see `wholeWeeks`.
  entries: TimeEntry[];
  schedule: ScheduleSlot[];
  weeklyHours: number;
  // The day the person arrived: nothing was due before.
  since: string;
  from: string;
  to: string;
  now: Date;
}

const monday = (date: string) => addDays(date, 1 - isoWeekday(date));

// Contract hours only compare to full weeks, so weeks are never cut by the period.
export const wholeWeeks = (from: string, to: string) => ({
  from: monday(from),
  to: addDays(monday(to), 6),
});

export function personReport(input: PersonReportInput) {
  const { entries, schedule, weeklyHours, since, from, to, now } = input;
  const inPeriod = (day: string) => from <= day && day <= to;
  const periodEntries = entries.filter((e) =>
    inPeriod(localDate(e.clockIn, COMPANY_TZ)),
  );

  const worked = dailyMinutes(entries, COMPANY_TZ);
  const daily = daysBetween(from, to).map((date) => ({
    date,
    minutes: worked.get(date) ?? 0,
  }));

  const workedByWeek = weeklyMinutes(worked);
  const today = localDate(now, COMPANY_TZ);
  const weeks = wholeWeeks(from, to);
  const weekly = daysBetween(weeks.from, weeks.to)
    .filter((day) => isoWeekday(day) === 7)
    .map((sunday) => {
      const week = isoWeek(sunday);
      const minutes = workedByWeek.get(week) ?? 0;
      return {
        week,
        minutes,
        // The contract is owed from the first full week only.
        contractGapMinutes:
          since <= monday(sunday)
            ? contractGapMinutes(minutes, weeklyHours)
            : null,
        complete: sunday < today,
      };
    });
  const gaps = weekly
    .filter((w) => w.complete)
    .map((w) => w.contractGapMinutes)
    .filter((gap) => gap !== null);

  return {
    totalMinutes: daily.reduce((sum, d) => sum + d.minutes, 0),
    daily,
    weekly,
    contractGapMinutes: gaps.length
      ? gaps.reduce((sum, gap) => sum + gap, 0)
      : null,
    punctuality: punctuality(periodEntries, COMPANY_TZ, schedule),
    // Computed on the whole weeks: a rest period starts the day before.
    alerts: complianceAlerts(entries, COMPANY_TZ).filter(
      (a) => a.rule === 'weekly_max' || inPeriod(a.period),
    ),
    suspiciousCount: periodEntries.filter((e) => isSuspicious(e, now)).length,
  };
}
