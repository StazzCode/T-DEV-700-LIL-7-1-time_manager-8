import { randomUUID } from 'node:crypto';
import { db } from '../src/prisma/db.js';
import { startApp, type Person, type TestApp } from './helpers.js';

describe('correction requests (e2e)', () => {
  let t: TestApp;
  let manager: Person;
  let otherManager: Person;
  let employee: Person;
  let outsider: Person;

  beforeAll(async () => {
    t = await startApp();
    manager = await t.person('manager');
    otherManager = await t.person('manager');
    employee = await t.person();
    outsider = await t.person();
    await t.team(manager, [employee]);
    await t.team(otherManager, [outsider, manager]);
  });
  afterAll(() => t?.stop());

  const entry = (user: Person, clockIn: string, clockOut: string | null) =>
    db.orm.public.TimeEntry.create({ userId: user.id, clockIn, clockOut });
  const hours = (day: string, from = '08', to = '12') => ({
    requestedClockIn: `${day}T${from}:00:00.000Z`,
    requestedClockOut: `${day}T${to}:00:00.000Z`,
  });
  const ask = (body: object, as = employee) =>
    t.call('post', '/corrections', as).send({ reason: 'Oubli', ...body });
  const review = (id: string, body: object, as = manager) =>
    t.call('patch', `/corrections/${id}`, as).send(body);

  it('is asked, approved, and applied to the entry', async () => {
    const open = await entry(employee, '2026-03-02T08:05:00Z', null);
    const { body: asked } = await ask({
      timeEntryId: open.id,
      ...hours('2026-03-02'),
    }).expect(201);
    expect(asked).toMatchObject({
      timeEntryId: open.id,
      requester: { id: employee.id },
      currentClockIn: '2026-03-02T08:05:00.000Z',
      currentClockOut: null,
      ...hours('2026-03-02'),
      reason: 'Oubli',
      status: 'pending',
      reviewer: null,
      reviewedAt: null,
    });
    // Nothing changes before the review (R-11).
    expect(
      (await db.orm.public.TimeEntry.first({ id: open.id }))?.clockOut,
    ).toBeNull();

    const { body: done } = await review(asked.id, {
      status: 'approved',
      reviewComment: 'Vu',
    }).expect(200);
    expect(done).toMatchObject({
      status: 'approved',
      reviewer: { id: manager.id },
      reviewComment: 'Vu',
    });

    const list = await t.call('get', '/me/time-entries', employee);
    expect(
      list.body.data.find((e: { id: string }) => e.id === open.id),
    ).toMatchObject({
      clockIn: '2026-03-02T08:00:00.000Z',
      clockOut: '2026-03-02T12:00:00.000Z',
      source: 'correction',
    });
    const log = await db.orm.public.AuditLog.where({
      entityId: open.id,
    }).first();
    expect(log).toMatchObject({
      actorId: manager.id,
      action: 'time_entry.corrected',
    });
  });

  it('creates the entry when the whole session was forgotten', async () => {
    const { body } = await ask(hours('2026-03-03')).expect(201);
    expect(body).toMatchObject({ timeEntryId: null, currentClockIn: null });
    const { body: done } = await review(body.id, {
      status: 'approved',
    }).expect(200);
    expect(
      await db.orm.public.TimeEntry.first({ id: done.timeEntryId }),
    ).toMatchObject({ userId: employee.id, source: 'correction' });
  });

  it('leaves the entry as it was when rejected', async () => {
    const row = await entry(
      employee,
      '2026-03-04T08:00:00Z',
      '2026-03-04T10:00:00Z',
    );
    const { body } = await ask({ timeEntryId: row.id, ...hours('2026-03-04') });
    await review(body.id, { status: 'rejected' }).expect(200);
    expect(await db.orm.public.TimeEntry.first({ id: row.id })).toMatchObject({
      clockOut: row.clockOut,
      source: 'web',
    });
    // A new request is possible afterwards.
    await ask({ timeEntryId: row.id, ...hours('2026-03-04') }).expect(201);
  });

  it('accepts one pending request per entry', async () => {
    const row = await entry(
      employee,
      '2026-03-05T08:00:00Z',
      '2026-03-05T10:00:00Z',
    );
    const body = { timeEntryId: row.id, ...hours('2026-03-05') };
    const statuses = (await Promise.all([ask(body), ask(body)]))
      .map((r) => r.status)
      .sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);
  });

  it('is reviewed once, even by two clicks at the same time', async () => {
    const { body } = await ask(hours('2026-03-06'));
    const statuses = (
      await Promise.all([
        review(body.id, { status: 'approved' }),
        review(body.id, { status: 'approved' }),
      ])
    )
      .map((r) => r.status)
      .sort((a, b) => a - b);
    expect(statuses).toEqual([200, 409]);
    await review(body.id, { status: 'rejected' }).expect(409);
  });

  it('stays pending when the approval would overlap another entry (R-08)', async () => {
    await entry(employee, '2026-03-09T09:00:00Z', '2026-03-09T10:00:00Z');
    const { body } = await ask(hours('2026-03-09')).expect(201);
    await review(body.id, { status: 'approved' }).expect(409);
    const list = await t
      .call('get', '/corrections?scope=team&status=pending', manager)
      .expect(200);
    expect(list.body.data.map((c: { id: string }) => c.id)).toContain(body.id);
  });

  it('is reviewed only by a manager of the person, never by oneself', async () => {
    const { body } = await ask(hours('2026-03-10'));
    await review(body.id, { status: 'approved' }, otherManager).expect(403);
    await review(body.id, { status: 'approved' }, employee).expect(403);

    const { body: own } = await ask(hours('2026-03-10'), manager).expect(201);
    await review(own.id, { status: 'approved' }, manager).expect(403);
    await review(own.id, { status: 'approved' }, otherManager).expect(200);
  });

  it('refuses the entry of someone else and impossible times', async () => {
    const foreign = await entry(
      outsider,
      '2026-03-11T08:00:00Z',
      '2026-03-11T09:00:00Z',
    );
    await ask({ timeEntryId: foreign.id, ...hours('2026-03-11') }).expect(404);
    await ask({ timeEntryId: randomUUID(), ...hours('2026-03-11') }).expect(
      404,
    );
    await ask(hours('2026-03-11', '12', '08')).expect(400);
    await ask(hours('2999-01-01')).expect(400);
    await ask({ ...hours('2026-03-11'), reason: '' }).expect(400);
  });

  it('refuses an unknown decision or request', async () => {
    const { body } = await ask(hours('2026-03-12'));
    await review(body.id, { status: 'pending' }).expect(400);
    await review(randomUUID(), { status: 'approved' }).expect(404);
  });

  it('lists mine by default, and those of my teams to a manager', async () => {
    await ask(hours('2026-03-13'), outsider).expect(201);
    const mine = await t.call('get', '/corrections', outsider).expect(200);
    expect(mine.body.meta.total).toBe(1);
    expect(mine.body.data[0].requester.id).toBe(outsider.id);

    const team = await t
      .call('get', '/corrections?scope=team&pageSize=100', manager)
      .expect(200);
    expect(
      new Set(team.body.data.map((c: { requester: Person }) => c.requester.id)),
    ).toEqual(new Set([employee.id]));
    await t.call('get', '/corrections?scope=team', employee).expect(403);
    await t.call('get', '/corrections').expect(401);
  });
});
