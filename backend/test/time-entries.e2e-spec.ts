import { randomUUID } from 'node:crypto';
import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { hashPassword } from 'better-auth/crypto';
import { AppModule } from '../src/app.module.js';
import { db } from '../src/prisma/db.js';

// Needs DATABASE_URL pointing at a database with the contract applied, and BETTER_AUTH_SECRET.
describe('time entries (e2e)', () => {
  const email = `e2e.${randomUUID()}@trinity-market.example`;
  const password = 'e2e-password-123';
  let app: INestApplication;
  let userId: string;
  let cookie: string[];

  const http = () => request(app.getHttpServer());
  const post = (path: string) =>
    http().post(`/api/v1${path}`).set('Cookie', cookie);
  const get = (path: string) =>
    http().get(`/api/v1${path}`).set('Cookie', cookie);

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication({ bodyParser: false });
    app.setGlobalPrefix('api/v1');
    await app.init();

    const orm = db.orm.public;
    const user = await orm.User.create({
      email,
      emailVerified: true,
      name: 'E2E Test',
      firstName: 'E2E',
      lastName: 'Test',
    });
    userId = user.id;
    await orm.Account.create({
      id: randomUUID(),
      userId,
      accountId: userId,
      providerId: 'credential',
      password: await hashPassword(password),
      updatedAt: new Date().toISOString(),
    });

    const res = await http()
      .post('/api/v1/auth/sign-in/email')
      .send({ email, password })
      .expect(200);
    cookie = res.get('Set-Cookie')!;
  });

  // The tests below run in order and share the user's sessions.
  afterAll(async () => {
    if (userId) {
      await db.orm.public.TimeEntry.where((e) =>
        e.userId.eq(userId),
      ).deleteAndCount();
      await db.orm.public.User.where({ id: userId }).deleteAndCount();
    }
    await app?.close();
    await db.close();
  });

  it('requires a session', async () => {
    await http().post('/api/v1/time-entries/clock-in').expect(401);
  });

  it('refuses to clock out without an open session (R-02)', async () => {
    await post('/time-entries/clock-out').expect(409);
  });

  it('clocks in at the server time, ignoring any time sent by the client (R-03)', async () => {
    const before = Date.now();
    const res = await post('/time-entries/clock-in')
      .send({ clockIn: '2000-01-01T00:00:00Z' })
      .expect(201);
    expect(res.body.clockOut).toBeNull();
    expect(Date.parse(res.body.clockIn)).toBeGreaterThanOrEqual(before - 1000);
  });

  it('shows the open session', async () => {
    const res = await get('/time-entries/current').expect(200);
    expect(res.body.openEntry).toMatchObject({
      clockOut: null,
      suspicious: false,
    });
    expect(res.body.todayMinutes).toBe(0);
  });

  it('refuses a second clock-in while a session is open (R-01)', async () => {
    await post('/time-entries/clock-in').expect(409);
  });

  it('closes the session on clock-out', async () => {
    const res = await post('/time-entries/clock-out').expect(200);
    expect(res.body.clockOut).not.toBeNull();
    expect(res.body.durationMinutes).toBe(0);

    const current = await get('/time-entries/current').expect(200);
    expect(current.body.openEntry).toBeNull();
  });

  it('opens a single session when two clock-ins race (R-01)', async () => {
    const statuses = (
      await Promise.all([
        post('/time-entries/clock-in'),
        post('/time-entries/clock-in'),
      ])
    )
      .map((r) => r.status)
      .sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);
    await post('/time-entries/clock-out').expect(200);
  });

  it('lists the history newest first, paginated', async () => {
    const res = await get('/me/time-entries?pageSize=1').expect(200);
    expect(res.body.meta).toEqual({ page: 1, pageSize: 1, total: 2 });
    expect(res.body.data).toHaveLength(1);

    const page2 = await get('/me/time-entries?page=2&pageSize=1').expect(200);
    expect(Date.parse(page2.body.data[0].clockIn)).toBeLessThan(
      Date.parse(res.body.data[0].clockIn),
    );
  });

  it('rejects a page size above 100', async () => {
    await get('/me/time-entries?pageSize=500').expect(400);
  });
});
