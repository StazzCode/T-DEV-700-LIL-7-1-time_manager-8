import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { hashPassword } from 'better-auth/crypto';
import { AppModule } from '../src/app.module.js';
import { db } from '../src/prisma/db.js';

type Method = 'get' | 'post' | 'patch' | 'delete';

const READ: [Method, string][] = [
  ['get', '/users'],
  ['get', '/users/some-id'],
  ['get', '/teams'],
  ['get', '/teams/some-id'],
];
const MANAGER_ONLY: [Method, string, object?][] = [
  [
    'post',
    '/users',
    { email: 'new@trinity-market.example', firstName: 'Ada', lastName: 'Test' },
  ],
  ['patch', '/users/some-id', { firstName: 'Ada' }],
  ['delete', '/users/some-id'],
  ['post', '/teams', { name: 'E2E', managerId: 'some-id' }],
  ['patch', '/teams/some-id', { name: 'E2E' }],
  ['delete', '/teams/some-id'],
  ['post', '/teams/some-id/members', { userId: 'some-id' }],
  ['delete', '/teams/some-id/members/some-id'],
];

// Who can reach which route: session required everywhere, writes for managers only.
describe('access control (e2e)', () => {
  const password = 'e2e-password-123';
  const userIds: string[] = [];
  let app: INestApplication;
  let employee: string[];
  let manager: string[];

  const call = (method: Method, path: string, cookie: string[] = []) =>
    request(app.getHttpServer())
      [method](`/api/v1${path}`)
      .set('Cookie', cookie);

  async function signInAs(role: 'employee' | 'manager') {
    const email = `e2e.${randomUUID()}@trinity-market.example`;
    const { id } = await db.orm.public.User.create({
      email,
      emailVerified: true,
      name: 'E2E Test',
      firstName: 'E2E',
      lastName: 'Test',
      role,
    });
    userIds.push(id);
    await db.orm.public.Account.create({
      id: randomUUID(),
      userId: id,
      accountId: id,
      providerId: 'credential',
      password: await hashPassword(password),
      updatedAt: new Date().toISOString(),
    });
    const res = await call('post', '/auth/sign-in/email')
      .send({ email, password })
      .expect(200);
    return res.get('Set-Cookie')!;
  }

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false });
    app.setGlobalPrefix('api/v1');
    await app.init();
    employee = await signInAs('employee');
    manager = await signInAs('manager');
  });

  afterAll(async () => {
    for (const id of userIds) {
      await db.orm.public.User.where({ id }).deleteAndCount();
    }
    await app?.close();
    await db.close();
  });

  it('refuses public sign-up', async () => {
    const res = await call('post', '/auth/sign-up/email').send({
      email: `e2e.${randomUUID()}@trinity-market.example`,
      password,
      name: 'Intruder',
    });
    expect(res.status).toBe(400);
  });

  it.each([...READ, ...MANAGER_ONLY])(
    'anonymous: %s %s is 401',
    async (method, path) => {
      await call(method, path).expect(401);
    },
  );

  it.each(READ)('employee: %s %s is 200', async (method, path) => {
    await call(method, path, employee).expect(200);
  });

  it.each(MANAGER_ONLY)(
    'employee: %s %s is 403',
    async (method, path, body) => {
      await call(method, path, employee).send(body).expect(403);
    },
  );

  it.each(MANAGER_ONLY)(
    'manager: %s %s is allowed',
    async (method, path, body) => {
      const res = await call(method, path, manager).send(body);
      expect(res.status).toBe(method === 'post' ? 201 : 200);
    },
  );
});
