import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { toInstants } from '../common/day-range.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TeamScopeService } from '../teams/team-scope.service.js';
import { parse } from '../time-entries/time-entry.view.js';
import { toSummary } from '../users/user.view.js';
import { personReport, wholeWeeks } from './calc/person-report.js';
import {
  COMPANY_TZ,
  daysBetween,
  isoWeekCount,
  localDate,
  teamAverage,
  workingDays,
} from './calc/time-calc.js';
import { ReportQueryDto } from './dto/report-query.dto.js';

const MAX_DAYS = 366;

const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);

@Injectable()
export class ReportsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TeamScopeService,
  ) {}

  async forUser(viewerId: string, userId: string, query: ReportQueryDto) {
    if (viewerId !== userId) {
      await this.scope.assertSupervises(viewerId, userId);
    }
    const period = toPeriod(query);
    const [report] = await this.peopleReports([userId], period);
    if (!report) throw new NotFoundException('Utilisateur introuvable.');
    const { contractGapMinutes: _gap, ...rest } = report;
    return { ...rest, ...period };
  }

  async forTeam(managerId: string, teamId: string, query: ReportQueryDto) {
    const memberIds = await this.scope.memberIds(managerId, teamId);
    const period = toPeriod(query);
    const [team, people] = await Promise.all([
      this.prisma.orm.Team.first({ id: teamId }),
      this.peopleReports(memberIds, period),
    ]);

    const totalMinutes = sum(people.map((p) => p.totalMinutes));
    const { from, to } = period;
    const openDays = workingDays(from, to);
    return {
      team: { id: teamId, name: team!.name },
      ...period,
      totalMinutes,
      // R-13
      // A weekend alone has no working day to share the hours between.
      averageDailyMinutes: openDays
        ? teamAverage(totalMinutes, people.length, openDays)
        : null,
      averageWeeklyMinutes: teamAverage(
        totalMinutes,
        people.length,
        isoWeekCount(from, to),
      ),
      daily: daysBetween(from, to).map((date, i) => ({
        date,
        minutes: sum(people.map((p) => p.daily[i].minutes)),
      })),
      punctuality: {
        onTime: sum(people.map((p) => p.punctuality.onTime)),
        worked: sum(people.map((p) => p.punctuality.worked)),
      },
      alertCount: sum(people.map((p) => p.alerts.length)),
      suspiciousCount: sum(people.map((p) => p.suspiciousCount)),
      members: people.map(
        ({ daily: _daily, weekly: _weekly, ...member }) => member,
      ),
    };
  }

  // Two queries for everyone, whatever the size of the team.
  private async peopleReports(
    userIds: string[],
    { from, to }: { from: string; to: string },
  ) {
    const weeks = wholeWeeks(from, to);
    const { since, until } = toInstants(weeks.from, weeks.to);
    const firstEntries = await this.prisma.orm.TimeEntry.where((e) =>
      e.userId.in(userIds),
    )
      .groupBy('userId')
      .aggregate((a) => ({ clockIn: a.min('clockIn') }));
    const people = await this.prisma.orm.User.where((u) => u.id.in(userIds))
      .where((u) => u.deletedAt.isNull())
      .include('workSchedules')
      .include('timeEntries', (entries) =>
        entries
          .where((e) => e.clockIn.gte(since!))
          .where((e) => e.clockIn.lt(until!)),
      )
      .orderBy([(u) => u.lastName.asc(), (u) => u.firstName.asc()])
      .all();

    const now = new Date();
    return people.map((person) => ({
      user: toSummary(person),
      weeklyHours: person.weeklyHours,
      ...personReport({
        entries: person.timeEntries.map(parse),
        schedule: person.workSchedules,
        weeklyHours: person.weeklyHours,
        since: arrival(
          person.createdAt,
          firstEntries.find((e) => e.userId === person.id)?.clockIn,
        ),
        from,
        to,
        now,
      }),
    }));
  }
}

// The account can be created after the first entries, when hours are imported.
function arrival(createdAt: string, firstClockIn?: string | null) {
  const days = [createdAt, firstClockIn ?? createdAt].map((instant) =>
    localDate(new Date(instant), COMPANY_TZ),
  );
  return days[0] < days[1] ? days[0] : days[1];
}

function toPeriod({ from, to }: ReportQueryDto) {
  if (!from || !to) {
    const today = localDate(new Date(), COMPANY_TZ);
    return wholeWeeks(today, today);
  }
  if (from > to) {
    throw new BadRequestException('« from » doit précéder « to ».');
  }
  const days = (Date.parse(to) - Date.parse(from)) / 86_400_000 + 1;
  if (days > MAX_DAYS) {
    throw new BadRequestException(
      `La période ne peut pas dépasser ${MAX_DAYS} jours.`,
    );
  }
  return { from, to };
}
