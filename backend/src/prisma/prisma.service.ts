import { Injectable } from '@nestjs/common';
import { db } from './db.js';

export type Orm = typeof db.orm.public;
export type LockUsers = (...ids: string[]) => Promise<void>;

@Injectable()
export class PrismaService {
  public readonly client = db;

  get orm(): Orm {
    return this.client.orm.public;
  }

  // Everything done through the given `orm` is committed together, or not at all.
  // `lockUsers` makes concurrent transactions on the same people wait for each other.
  // Call it once, before any other write, so that two transactions never wait in a circle.
  transaction<T>(
    run: (orm: Orm, lockUsers: LockUsers) => Promise<T>,
  ): Promise<T> {
    return this.client.transaction((tx) =>
      run(tx.orm.public, async (...ids) => {
        for (const id of [...new Set(ids)].sort()) {
          // Not FOR UPDATE: rows that only reference a user (audit log) must not wait.
          await tx.query(
            db.raw
              .sql`SELECT "id" FROM "User" WHERE "id" = ${id} FOR NO KEY UPDATE`
              .returnsRow({ id: 'pg/text@1' })
              .build(),
          );
        }
      }),
    );
  }
}
