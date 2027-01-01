import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { audit } from '../audit/audit.js';
import { toInstants } from '../common/day-range.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TeamScopeService } from '../teams/team-scope.service.js';
import { toSummary } from '../users/user.view.js';
import { ListTeamEntriesQueryDto } from './dto/list-team-entries-query.dto.js';
import { CreateEntryDto, UpdateEntryDto } from './dto/write-entry.dto.js';
import { writeEntry } from './entry-writer.js';
import { toApi } from './time-entry.view.js';

@Injectable()
export class TeamEntriesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TeamScopeService,
  ) {}

  async list(managerId: string, query: ListTeamEntriesQueryDto) {
    const { page, pageSize, userId, teamId, from, to } = query;
    const { since, until } = toInstants(from, to);

    let userIds = teamId
      ? await this.scope.memberIds(managerId, teamId)
      : await this.scope.supervisedIds(managerId);
    if (userId) {
      await this.scope.assertSupervises(managerId, userId);
      userIds = userIds.filter((id) => id === userId);
    }

    let entries = this.prisma.orm.TimeEntry.where((e) => e.userId.in(userIds));
    if (since) entries = entries.where((e) => e.clockIn.gte(since));
    if (until) entries = entries.where((e) => e.clockIn.lt(until));

    const now = new Date();
    const [rows, { total }] = await Promise.all([
      entries
        .include('user')
        .orderBy([(e) => e.clockIn.desc(), (e) => e.id.desc()])
        .limit(pageSize)
        .offset((page - 1) * pageSize)
        .all(),
      entries.aggregate((a) => ({ total: a.count() })),
    ]);
    return {
      data: rows.map((row) => ({
        ...toApi(row, now),
        user: toSummary(row.user!),
      })),
      meta: { page, pageSize, total },
    };
  }

  async create(managerId: string, { userId, ...dto }: CreateEntryDto) {
    const { id } = await this.prisma.transaction(async (orm, lockUsers) => {
      await this.scope.lockSupervised(orm, lockUsers, managerId, userId);
      return writeEntry(orm, { actorId: managerId, userId, ...dto });
    });
    return this.detail(id);
  }

  async update(managerId: string, id: string, dto: UpdateEntryDto) {
    const userId = await this.ownerOf(id);
    await this.prisma.transaction(async (orm, lockUsers) => {
      await this.scope.lockSupervised(orm, lockUsers, managerId, userId);
      await writeEntry(orm, {
        actorId: managerId,
        userId,
        entryId: id,
        ...dto,
      });
    });
    return this.detail(id);
  }

  // R-07: the session is long but real, it counts again.
  async verify(managerId: string, id: string) {
    const userId = await this.ownerOf(id);
    await this.prisma.transaction(async (orm, lockUsers) => {
      await this.scope.lockSupervised(orm, lockUsers, managerId, userId);
      const entry = await orm.TimeEntry.first({ id });
      if (entry?.verified) return;
      if (!entry?.clockOut) {
        throw new ConflictException(
          'Cette session est encore ouverte : corrigez-la avec une heure de départ.',
        );
      }
      await orm.TimeEntry.where({ id }).updateAndCount({ verified: true });
      await audit(orm, {
        actorId: managerId,
        action: 'time_entry.verified',
        entity: 'TimeEntry',
        entityId: id,
        changes: { verified: true },
      });
    });
    return this.detail(id);
  }

  private async ownerOf(id: string) {
    const entry = await this.prisma.orm.TimeEntry.first({ id });
    if (!entry) throw new NotFoundException('Pointage introuvable.');
    return entry.userId;
  }

  private async detail(id: string) {
    const row = (await this.prisma.orm.TimeEntry.where({ id })
      .include('user')
      .first())!;
    return { ...toApi(row, new Date()), user: toSummary(row.user!) };
  }
}
