import { Injectable } from '@nestjs/common';
import { db } from './db.js';

export type Orm = typeof db.orm.public;
export type LockUser = (id: string) => Promise<void>;

@Injectable()
export class PrismaService {
  public readonly client = db;

  get orm(): Orm {
    return this.client.orm.public;
  }

  // Everything done through the given `orm` is committed together, or not at all.
  // `lockUser` makes concurrent transactions on the same user wait for each other.
  transaction<T>(
    run: (orm: Orm, lockUser: LockUser) => Promise<T>,
  ): Promise<T> {
    return this.client.transaction((tx) =>
      run(tx.orm.public, async (id) => {
        await tx.query(
          db.raw.sql`SELECT "id" FROM "User" WHERE "id" = ${id} FOR UPDATE`
            .returnsRow({ id: 'pg/text@1' })
            .build(),
        );
      }),
    );
  }
}
