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
    // Still a forgotten session to whoever reads the request later.
    expect(done).toMatchObject({ currentClockIn: null, currentClockOut: null });
  });

  it('keeps showing the hours it was about once approved', async () => {
    const row = await entry(
      employee,
      '2026-03-16T09:00:00Z',
      '2026-03-16T10:00:00Z',
    );
    const { body } = await ask({ timeEntryId: row.id, ...hours('2026-03-16') });
    const { body: done } = await review(body.id, { status: 'approved' }).expect(
      200,
    );
    expect(done).toMatchObject({
      currentClockIn: '2026-03-16T09:00:00.000Z',
      currentClockOut: '2026-03-16T10:00:00.000Z',
      ...hours('2026-03-16'),
    });
  });

  it('does not overwrite an entry corrected since the request', async () => {
    const closed = await entry(
      employee,
      '2026-03-17T08:00:00Z',
      '2026-03-17T10:00:00Z',
    );
    const open = await entry(employee, '2026-03-18T08:00:00Z', null);
    for (const [row, day] of [
      [closed, '2026-03-17'],
      [open, '2026-03-18'],
    ] as const) {
      const { body } = await ask({ timeEntryId: row.id, ...hours(day) });
      await t
        .call('patch', `/time-entries/${row.id}`, manager)
        .send({
          clockIn: `${day}T08:00:00Z`,
          clockOut: `${day}T11:00:00Z`,
          reason: 'Vu sur place',
        })
        .expect(200);
      await review(body.id, { status: 'approved' }).expect(409);
      const after = await db.orm.public.TimeEntry.first({ id: row.id });
      expect(new Date(after!.clockOut!).toISOString()).toBe(
        `${day}T11:00:00.000Z`,
      );
      await review(body.id, { status: 'rejected' }).expect(200);
    }
  });

  it('does not overwrite an entry confirmed since the request (R-07)', async () => {
    const long = await entry(
      employee,
      '2026-03-23T06:00:00Z',
      '2026-03-23T19:00:00Z',
    );
    const body = { timeEntryId: long.id, ...hours('2026-03-23') };
    const { body: old } = await ask(body).expect(201);
    await t
      .call('patch', `/time-entries/${long.id}/verify`, manager)
      .expect(200);
    await review(old.id, { status: 'approved' }).expect(409);
    await review(old.id, { status: 'rejected' }).expect(200);
    // Asked with the confirmation already known, it can be approved.
    const { body: again } = await ask(body).expect(201);
    await review(again.id, { status: 'approved' }).expect(200);
  });

  it('is not created for an account being deleted', async () => {
    const person = await t.person();
    const res = await t.whileChanging(
      person,
      (orm) =>
        orm.User.where({ id: person.id }).updateAndCount({
          deletedAt: new Date().toISOString(),
        }),
      ask(hours('2026-03-24'), person),
    );
    expect(res.status).toBe(404);
  });

  it('can be approved after the person closed the forgotten session to start a new one', async () => {
    const person = await t.person();
    const boss = await t.person('manager');
    await t.team(boss, [person]);
    const open = await entry(person, '2026-03-19T08:00:00Z', null);
    const { body } = await ask(
      { timeEntryId: open.id, ...hours('2026-03-19') },
      person,
    ).expect(201);
    const { body: out } = await t
      .call('post', '/time-entries/clock-out', person)
      .expect(200);
    // The manager sees both: nothing at the time of the request, closed since.
    const list = await t
      .call('get', '/corrections?scope=team', boss)
      .expect(200);
    expect(list.body.data[0]).toMatchObject({
      currentClockOut: null,
      entryClockOut: out.clockOut,
    });
    await review(body.id, { status: 'approved' }, boss).expect(200);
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

  it.each([
    ['approved', 'rejected'],
    ['approved', 'approved'],
  ])(
    'is %s or %s, never both at once',
    async (one, two) => {
      const boss = await t.person('manager');
      for (let round = 0; round < 10; round++) {
        const person = await t.person();
        await t.team(boss, [person]);
        const row = await entry(
          person,
          '2026-03-20T09:00:00Z',
          '2026-03-20T10:00:00Z',
        );
        const { body } = await ask(
          { timeEntryId: row.id, ...hours('2026-03-20') },
          person,
        );
        const answers = await Promise.all([
          review(body.id, { status: one }, boss),
          review(body.id, { status: two }, boss),
        ]);
        expect(answers.map((r) => r.status).sort((a, b) => a - b)).toEqual([
          200, 409,
        ]);
        const { status } = (await db.orm.public.CorrectionRequest.first({
          id: body.id,
        }))!;
        expect(status).toBe(answers.find((r) => r.status === 200)!.body.status);
        // The entry and the log follow the decision that was kept.
        const applied = status === 'approved' ? 1 : 0;
        expect(
          (await db.orm.public.TimeEntry.first({ id: row.id }))!.source,
        ).toBe(applied ? 'correction' : 'web');
        expect(
          await db.orm.public.AuditLog.where({ entityId: row.id }).all(),
        ).toHaveLength(applied);
      }
    },
    30_000,
  );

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
