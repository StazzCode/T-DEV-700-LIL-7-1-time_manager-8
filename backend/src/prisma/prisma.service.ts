import { Injectable } from '@nestjs/common';
import { db } from './db.js';

export type Orm = typeof db.orm.public;

@Injectable()
export class PrismaService {
  public readonly client = db;

  get orm(): Orm {
    return this.client.orm.public;
  }

  // Everything done through the given `orm` is committed together, or not at all.
  transaction<T>(run: (orm: Orm) => Promise<T>): Promise<T> {
    return this.client.transaction((tx) => run(tx.orm.public));
  }
}
