import { Injectable } from '@nestjs/common';
import { db } from './db.js';

export type Orm = typeof db.orm.public;
export type LockUsers = (...ids: string[]) => Promise<void>;
export type LockTeam = (id: string) => Promise<void>;

@Injectable()
export class PrismaService {
  public readonly client = db;

  get orm(): Orm {
    return this.client.orm.public;
  }

  // Everything done through the given `orm` is committed together, or not at all.
  // The locks make concurrent transactions on the same rows wait for each other, and
  // what was checked before must be read again after them. Always people first, all in
  // one call, then the team, then the writes: two transactions never wait in a circle.
  transaction<T>(
    run: (orm: Orm, lockUsers: LockUsers, lockTeam: LockTeam) => Promise<T>,
  ): Promise<T> {
    return this.client.transaction((tx) => {
      const lockUsers: LockUsers = async (...ids) => {
        for (const id of [...new Set(ids)].sort()) {
          // Not FOR UPDATE: rows that only reference a user (audit log) must not wait.
          await tx.query(
            db.raw
              .sql`SELECT "id" FROM "User" WHERE "id" = ${id} FOR NO KEY UPDATE`
              .returnsRow({ id: 'pg/text@1' })
              .build(),
          );
        }
      };
      const lockTeam: LockTeam = async (id) => {
        await tx.query(
          db.raw
            .sql`SELECT "id" FROM "Team" WHERE "id" = ${id} FOR NO KEY UPDATE`
            .returnsRow({ id: 'pg/text@1' })
            .build(),
        );
      };
      return run(tx.orm.public, lockUsers, lockTeam);
    });
  }
}
