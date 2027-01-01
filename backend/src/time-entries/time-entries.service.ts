import { ConflictException, Injectable } from '@nestjs/common';
import { or } from '@prisma/orm-postgres/orm-client';
import { violatesUnique } from '../prisma/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import {
  COMPANY_TZ,
  dailyMinutes,
  isoWeek,
  localDate,
  weeklyMinutes,
} from '../reports/calc/time-calc.js';
import { getActive } from '../users/active-user.js';
import { parse, toApi } from './time-entry.view.js';

const MINUTE = 60_000;
// Any session of the current ISO week started less than 8 days ago.
const WEEK_LOOKBACK_MS = 8 * 24 * 60 * MINUTE;

@Injectable()
export class TimeEntriesService {
  constructor(private readonly prisma: PrismaService) {}

  private mine(userId: string) {
    return this.prisma.client.orm.public.TimeEntry.where((e) =>
      e.userId.eq(userId),
    );
  }

  // R-01, R-03: the time comes from the server, the unique index settles concurrent clicks.
  // The lock is the one of `writeEntry`: a clock-in or clock-out never crosses a correction.
  async clockIn(userId: string) {
    try {
      return await this.prisma.transaction(async (orm, lockUsers) => {
        await lockUsers(userId);
        await getActive(orm, userId);
        const now = new Date();
        const row = await orm.TimeEntry.create({
          userId,
          clockIn: now.toISOString(),
        });
        return toApi(row, now);
      });
    } catch (e) {
      if (violatesUnique(e, 'one_open_entry_per_user')) {
        throw new ConflictException('Vous avez déjà une session en cours.');
      }
      throw e;
    }
  }

  // R-02
  async clockOut(userId: string) {
    return this.prisma.transaction(async (orm, lockUsers) => {
      await lockUsers(userId);
      const now = new Date();
      const [row] = await orm.TimeEntry.where({ userId })
        .where((e) => e.clockOut.isNull())
        .where((e) => e.clockIn.lt(now.toISOString()))
        .updateAll({ clockOut: now.toISOString() });
      if (!row) throw new ConflictException('Aucune session en cours.');
      return toApi(row, now);
    });
  }

  async current(userId: string) {
    const now = new Date();
    const since = new Date(now.getTime() - WEEK_LOOKBACK_MS).toISOString();
    const rows = await this.mine(userId)
      .where((e) => or(e.clockIn.gte(since), e.clockOut.isNull()))
      .all();

    const daily = dailyMinutes(rows.map(parse), COMPANY_TZ);
    const today = localDate(now, COMPANY_TZ);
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
