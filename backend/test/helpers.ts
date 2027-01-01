import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { hashPassword } from 'better-auth/crypto';
import { AppModule } from '../src/app.module.js';
import { db } from '../src/prisma/db.js';

type Method = 'get' | 'post' | 'patch' | 'delete';
type Role = 'employee' | 'manager';

export const PASSWORD = 'e2e-password-123';

export interface Person {
  id: string;
  email: string;
  cookie: string[];
}

// Boots the real application on the test database, and removes what a spec created.
export async function startApp() {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app: INestApplication = moduleRef.createNestApplication({
    bodyParser: false,
  });
  app.setGlobalPrefix('api/v1');
  await app.init();

  const orm = db.orm.public;
  const password = await hashPassword(PASSWORD);
  const userIds: string[] = [];

  const call = (method: Method, path: string, as?: { cookie: string[] }) =>
    request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Cookie', as?.cookie ?? []);

  const signIn = async (email: string, pass = PASSWORD) => {
    const res = await call('post', '/auth/sign-in/email')
      .send({ email, password: pass })
      .expect(200);
    return res.get('Set-Cookie')!;
  };

  return {
    call,
    signIn,
    // Users created through the API must be tracked too, so that they are cleaned up.
    track: (id: string) => userIds.push(id),

    async person(
      role: Role = 'employee',
      names: { firstName?: string; lastName?: string } = {},
    ): Promise<Person> {
      const { firstName = 'E2E', lastName = 'Test' } = names;
      const email = `e2e.${randomUUID()}@trinity-market.example`;
      const { id } = await orm.User.create({
        email,
        emailVerified: true,
        name: `${firstName} ${lastName}`,
        firstName,
        lastName,
        role,
      });
      userIds.push(id);
      await orm.Account.create({
        id: randomUUID(),
        userId: id,
        accountId: id,
        providerId: 'credential',
        password,
        updatedAt: new Date().toISOString(),
      });
      return { id, email, cookie: await signIn(email) };
    },

    async team(manager: Person, members: Person[] = []) {
      const team = await orm.Team.create({
        name: `E2E ${randomUUID()}`,
        managerId: manager.id,
      });
      for (const { id } of members) {
        await orm.TeamMember.create({ teamId: team.id, userId: id });
      }
      return team;
    },

    // Sends the request while a transaction holds the person, then commits it: the request
    // has made its first checks on the old state and must notice the change.
    async whileChanging(
      { id }: Person,
      change: (orm: typeof db.orm.public) => Promise<unknown>,
      req: request.Test,
    ) {
      let answer: Promise<request.Response>;
      await db.transaction(async (tx) => {
        await tx.orm.public.User.where({ id }).updateAndCount({ phone: null });
        await change(tx.orm.public);
        answer = req.then((res) => res);
        await new Promise((resolve) => setTimeout(resolve, 300));
      });
      return answer!;
    },

    async stop() {
      if (userIds.length) {
        await orm.CorrectionRequest.where((c) =>
          c.requesterId.in(userIds),
        ).deleteAndCount();
        await orm.AuditLog.where((a) => a.actorId.in(userIds)).deleteAndCount();
        await orm.TimeEntry.where((e) => e.userId.in(userIds)).deleteAndCount();
        await orm.Team.where((t) => t.managerId.in(userIds)).deleteAndCount();
        await orm.User.where((u) => u.id.in(userIds)).deleteAndCount();
      }
      await app.close();
      await db.close();
    },
  };
}

export type TestApp = Awaited<ReturnType<typeof startApp>>;
