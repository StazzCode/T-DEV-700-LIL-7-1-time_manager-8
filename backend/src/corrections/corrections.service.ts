import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { violatesUnique } from '../prisma/errors.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { TeamScopeService } from '../teams/team-scope.service.js';
import { checkTimes, writeEntry } from '../time-entries/entry-writer.js';
import { toSummary } from '../users/user.view.js';
import { CreateCorrectionDto } from './dto/create-correction.dto.js';
import { ListCorrectionsQueryDto } from './dto/list-corrections-query.dto.js';
import { ReviewCorrectionDto } from './dto/review-correction.dto.js';

const iso = (value: string) => new Date(value).toISOString();
const isoOrNull = (value?: string | null) => (value ? iso(value) : null);

// R-11: the employee asks, their manager decides, and the entry changes only then.
@Injectable()
export class CorrectionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: TeamScopeService,
  ) {}

  async list(viewerId: string, query: ListCorrectionsQueryDto) {
    const { page, pageSize, scope, status } = query;
    const requesterIds =
      scope === 'team' ? await this.scope.supervisedIds(viewerId) : [viewerId];

    let requests = this.withDetails().where((c) =>
      c.requesterId.in(requesterIds),
    );
    if (status) requests = requests.where((c) => c.status.eq(status));

    const [rows, { total }] = await Promise.all([
      requests
        .orderBy([(c) => c.createdAt.desc(), (c) => c.id.desc()])
        .limit(pageSize)
        .offset((page - 1) * pageSize)
        .all(),
      requests.aggregate((a) => ({ total: a.count() })),
    ]);
    return { data: rows.map(toApi), meta: { page, pageSize, total } };
  }

  async create(requesterId: string, dto: CreateCorrectionDto) {
    checkTimes({
      clockIn: dto.requestedClockIn,
      clockOut: dto.requestedClockOut,
    });
    const timeEntryId = dto.timeEntryId ?? null;
    if (timeEntryId) {
      const entry = await this.prisma.orm.TimeEntry.first({ id: timeEntryId });
      // Same answer for a missing entry and one of someone else.
      if (entry?.userId !== requesterId) {
        throw new NotFoundException('Pointage introuvable.');
      }
    }
    try {
      const { id } = await this.prisma.orm.CorrectionRequest.create({
        timeEntryId,
        requesterId,
        requestedClockIn: iso(dto.requestedClockIn),
        requestedClockOut: iso(dto.requestedClockOut),
        reason: dto.reason,
      });
      return await this.detail(id);
    } catch (e) {
      if (violatesUnique(e, 'one_pending_correction_per_entry')) {
        throw new ConflictException(
          'Une demande est déjà en attente pour ce pointage.',
        );
      }
      throw e;
    }
  }

  async review(reviewerId: string, id: string, dto: ReviewCorrectionDto) {
    const request = await this.prisma.orm.CorrectionRequest.first({ id });
    if (!request) throw new NotFoundException('Demande introuvable.');
    // Nobody supervises themselves, so this also rules out one's own requests.
    await this.scope.assertSupervises(reviewerId, request.requesterId);

    await this.prisma.transaction(async (orm, lockUser) => {
      // The condition on the status lets a single decision through.
      const decided = await orm.CorrectionRequest.where({
        id,
        status: 'pending',
      }).update({
        status: dto.status,
        reviewerId,
        reviewComment: dto.reviewComment ?? null,
        reviewedAt: new Date().toISOString(),
      });
      if (!decided) {
        throw new ConflictException('Cette demande a déjà été traitée.');
      }
      if (dto.status === 'rejected') return;

      const entry = await writeEntry(orm, lockUser, {
        actorId: reviewerId,
        userId: request.requesterId,
        entryId: request.timeEntryId,
        clockIn: request.requestedClockIn,
        clockOut: request.requestedClockOut,
        reason: request.reason,
      });
      await orm.CorrectionRequest.where({ id }).update({
        timeEntryId: entry.id,
      });
    });
    return this.detail(id);
  }

  private withDetails() {
    return this.prisma.orm.CorrectionRequest.include('requester')
      .include('reviewer')
      .include('timeEntry');
  }

  private async detail(id: string) {
    return toApi((await this.withDetails().where({ id }).first())!);
  }
}

type Row = NonNullable<
  Awaited<ReturnType<ReturnType<CorrectionsService['withDetails']>['first']>>
>;

function toApi(row: Row) {
  return {
    id: row.id,
    timeEntryId: row.timeEntryId,
    requester: toSummary(row.requester!),
    currentClockIn: isoOrNull(row.timeEntry?.clockIn),
    currentClockOut: isoOrNull(row.timeEntry?.clockOut),
    requestedClockIn: iso(row.requestedClockIn),
    requestedClockOut: iso(row.requestedClockOut),
    reason: row.reason,
    status: row.status,
    reviewer: row.reviewer && toSummary(row.reviewer),
    reviewComment: row.reviewComment,
    reviewedAt: isoOrNull(row.reviewedAt),
    createdAt: iso(row.createdAt),
  };
}
