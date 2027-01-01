import {
  BadRequestException,
  ConflictException,
  NotFoundException,
} from '@nestjs/common';
import { or } from '@prisma/orm-postgres/orm-client';
import { audit } from '../audit/audit.js';
import type { LockUsers, Orm } from '../prisma/prisma.service.js';

interface Times {
  clockIn: string;
  clockOut: string;
}

interface EntryWrite extends Times {
  actorId: string;
  userId: string;
  // The entry to correct. Without it, a new one is added.
  entryId?: string | null;
  reason: string;
}

// Longer is a typing mistake: no one works a day and a night in a row.
const MAX_DURATION_MS = 24 * 3_600_000;

const iso = (value: string) => new Date(value).toISOString();

export function checkTimes({ clockIn, clockOut }: Times) {
  if (Date.parse(clockOut) <= Date.parse(clockIn)) {
    throw new BadRequestException("Le départ doit être après l'arrivée.");
  }
  if (Date.parse(clockOut) - Date.parse(clockIn) > MAX_DURATION_MS) {
    throw new BadRequestException(
      'Un pointage ne peut pas dépasser 24 heures.',
    );
  }
  if (Date.parse(clockOut) > Date.now()) {
    throw new BadRequestException('Le départ ne peut pas être dans le futur.');
  }
}

// The only way to write a session with chosen times: no overlap (R-08), always logged (R-11).
// The result is marked verified, since a manager has just settled it (R-07).
export async function writeEntry(
  orm: Orm,
  lockUsers: LockUsers,
  { actorId, userId, entryId, reason, ...times }: EntryWrite,
) {
  checkTimes(times);
  const after = { clockIn: iso(times.clockIn), clockOut: iso(times.clockOut) };

  // Clock-ins and clock-outs take this lock too.
  await lockUsers(userId);

  const entries = orm.TimeEntry.where({ userId });
  const previous = entryId ? await entries.first({ id: entryId }) : null;
  if (entryId && !previous)
    throw new NotFoundException('Pointage introuvable.');

  let others = entries
    .where((e) => e.clockIn.lt(after.clockOut))
    .where((e) => or(e.clockOut.isNull(), e.clockOut.gt(after.clockIn)));
  if (entryId) others = others.where((e) => e.id.neq(entryId));
  if (await others.first()) {
    throw new ConflictException(
      'Ces horaires chevauchent un autre pointage de la personne.',
    );
  }

  const values = { ...after, source: 'correction', verified: true } as const;
  const written = previous
    ? (await orm.TimeEntry.where({ id: previous.id }).update(values))!
    : await orm.TimeEntry.create({ userId, ...values });

  await audit(orm, {
    actorId,
    action: previous ? 'time_entry.corrected' : 'time_entry.created',
    entity: 'TimeEntry',
    entityId: written.id,
    changes: {
      ...(previous && {
        before: {
          clockIn: iso(previous.clockIn),
          clockOut: previous.clockOut && iso(previous.clockOut),
        },
      }),
      after,
      reason,
    },
  });
  return written;
}
