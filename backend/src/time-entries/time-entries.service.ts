import { ConflictException, Injectable } from '@nestjs/common';
import { or } from '@prisma/orm-postgres/orm-client';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  dailyMinutes,
  isoWeek,
  isSuspicious,
  localDate,
  weeklyMinutes,
} from '../reports/calc/time-calc.js';

const TZ = 'Europe/Paris';
const MINUTE = 60_000;
// Any session of the current ISO week started less than 8 days ago.
const WEEK_LOOKBACK_MS = 8 * 24 * 60 * MINUTE;

interface Row {
  id: string;
  clockIn: string;
  clockOut: string | null;
  source: string;
}

function parse(row: Row) {
  return {
    clockIn: new Date(row.clockIn),
    clockOut: row.clockOut ? new Date(row.clockOut) : null,
  };
}

function toApi(row: Row, now: Date) {
  const { clockIn, clockOut } = parse(row);
  return {
    id: row.id,
    clockIn: clockIn.toISOString(),
    clockOut: clockOut?.toISOString() ?? null,
    source: row.source,
    durationMinutes: clockOut
      ? Math.round((clockOut.getTime() - clockIn.getTime()) / MINUTE)
      : null,
    suspicious: isSuspicious({ clockIn, clockOut }, now),
  };
}

@Injectable()
export class TimeEntriesService {
  constructor(private readonly prisma: PrismaService) {}

  private mine(userId: string) {
    return this.prisma.client.orm.public.TimeEntry.where((e) =>
      e.userId.eq(userId),
    );
  }

  // R-01, R-03: the time comes from the server, the unique index settles concurrent clicks.
  async clockIn(userId: string) {
    const now = new Date();
    try {
      const row = await this.prisma.client.orm.public.TimeEntry.create({
        userId,
        clockIn: now.toISOString(),
      });
      return toApi(row, now);
    } catch (e) {
      const { sqlState, constraint } = e as {
        sqlState?: string;
        constraint?: string;
      };
      if (
        sqlState === '23505' &&
        constraint?.startsWith('one_open_entry_per_user')
      ) {
        throw new ConflictException('Vous avez déjà une session en cours.');
      }
      throw e;
    }
  }

  // R-02
  async clockOut(userId: string) {
    const now = new Date();
    const row = await this.mine(userId)
      .where((e) => e.clockOut.isNull())
      .update({ clockOut: now.toISOString() });
    if (!row) throw new ConflictException('Aucune session en cours.');
    return toApi(row, now);
  }

  async current(userId: string) {
    const now = new Date();
    const since = new Date(now.getTime() - WEEK_LOOKBACK_MS).toISOString();
    const rows = await this.mine(userId)
      .where((e) => or(e.clockIn.gte(since), e.clockOut.isNull()))
      .all();

    const daily = dailyMinutes(rows.map(parse), TZ);
    const today = localDate(now, TZ);
    const open = rows.find((r) => r.clockOut === null);
    return {
      openEntry: open ? toApi(open, now) : null,
      todayMinutes: daily.get(today) ?? 0,
      weekMinutes: weeklyMinutes(daily).get(isoWeek(today)) ?? 0,
    };
  }

  async history(userId: string, page: number, pageSize: number) {
    const now = new Date();
    const [rows, { total }] = await Promise.all([
      this.mine(userId)
        .orderBy([(e) => e.clockIn.desc(), (e) => e.id.desc()])
        .limit(pageSize)
        .offset((page - 1) * pageSize)
        .all(),
      this.mine(userId).aggregate((a) => ({ total: a.count() })),
    ]);
    return {
      data: rows.map((r) => toApi(r, now)),
      meta: { page, pageSize, total },
    };
  }
}
