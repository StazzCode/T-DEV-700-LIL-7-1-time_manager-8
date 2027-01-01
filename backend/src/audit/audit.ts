import type { Orm } from '../prisma/prisma.service.js';

interface AuditEvent {
  actorId: string;
  action: string;
  entity: string;
  entityId: string;
  changes: object;
}

// Written in the transaction of the change itself: one never exists without the other.
export async function audit(orm: Orm, { changes, ...event }: AuditEvent) {
  await orm.AuditLog.create({ ...event, changes: JSON.stringify(changes) });
}
