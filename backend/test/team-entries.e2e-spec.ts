import { randomUUID } from 'node:crypto';
import { db } from '../src/prisma/db.js';
import { startApp, type Person, type TestApp } from './helpers.js';

// What a manager does with the time entries of their teams.
describe('team time entries (e2e)', () => {
  let t: TestApp;
  let manager: Person;
  let otherManager: Person;
  let employee: Person;
  let colleague: Person;
  let outsider: Person;
  let teamId: string;

  beforeAll(async () => {
    t = await startApp();
    manager = await t.person('manager');
    otherManager = await t.person('manager');
    employee = await t.person();
    colleague = await t.person();
    outsider = await t.person();
    teamId = (await t.team(manager, [employee, colleague])).id;
    await t.team(otherManager, [outsider]);
  });
  afterAll(() => t?.stop());

  const entry = (user: Person, clockIn: string, clockOut: string | null) =>
    db.orm.public.TimeEntry.create({ userId: user.id, clockIn, clockOut });
  const add = (body: object, as = manager) =>
    t.call('post', '/time-entries', as).send({
      userId: employee.id,
      reason: 'Badge oublié',
      ...body,
    });

  describe('listing', () => {
    it('lists the entries of the led teams only, newest first', async () => {
      const old = await entry(
        employee,
        '2026-03-02T08:00:00Z',
        '2026-03-02T11:00:00Z',
      );
      const recent = await entry(
        colleague,
        '2026-03-03T08:00:00Z',
        '2026-03-03T21:00:00Z',
      );
      const foreign = await entry(
        outsider,
        '2026-03-03T08:00:00Z',
        '2026-03-03T09:00:00Z',
      );

      const res = await t
        .call('get', '/time-entries?from=2026-03-02&to=2026-03-03', manager)
        .expect(200);
      expect(res.body.meta).toEqual({ page: 1, pageSize: 20, total: 2 });
      expect(res.body.data).toMatchObject([
        { id: recent.id, user: { id: colleague.id }, suspicious: true },
        { id: old.id, durationMinutes: 180, suspicious: false },
      ]);
      expect(JSON.stringify(res.body)).not.toContain(foreign.id);
    });

    it('filters by person and by team', async () => {
      const range = 'from=2026-03-02&to=2026-03-03';
      const one = await t
        .call('get', `/time-entries?${range}&userId=${employee.id}`, manager)
        .expect(200);
      expect(one.body.meta.total).toBe(1);
      const all = await t
        .call('get', `/time-entries?${range}&teamId=${teamId}`, manager)
        .expect(200);
      expect(all.body.meta.total).toBe(2);

      await t
        .call('get', `/time-entries?userId=${outsider.id}`, manager)
        .expect(403);
      await t
        .call('get', `/time-entries?teamId=${teamId}`, otherManager)
        .expect(403);
    });

    it('takes the bounds as days in Paris', async () => {
      // 23:30 UTC on June 1st is 01:30 on June 2nd in Paris.
      await entry(employee, '2026-06-01T23:30:00Z', '2026-06-02T00:30:00Z');
      const on = async (day: string) =>
        (
          await t
            .call('get', `/time-entries?from=${day}&to=${day}`, manager)
            .expect(200)
        ).body.meta.total;
      expect(await on('2026-06-01')).toBe(0);
      expect(await on('2026-06-02')).toBe(1);
    });

    it.each([
      'from=2026-02-30',
      'from=01/02/2026',
      'to=9999-12-31',
      'from=2026-03-02&to=2026-03-01',
    ])('refuses %s', async (query) => {
      await t.call('get', `/time-entries?${query}`, manager).expect(400);
    });

    it('is closed to employees', async () => {
      await t.call('get', '/time-entries', employee).expect(403);
    });
  });

  describe('entry by a manager', () => {
    it('adds a forgotten session and logs who did it', async () => {
      const res = await add({
        clockIn: '2026-04-01T07:00:00Z',
        clockOut: '2026-04-01T10:00:00Z',
      }).expect(201);
      expect(res.body).toMatchObject({
        source: 'correction',
        verified: true,
        durationMinutes: 180,
        user: { id: employee.id },
      });

      const log = await db.orm.public.AuditLog.where({
        entityId: res.body.id,
      }).first();
      expect(log).toMatchObject({
        actorId: manager.id,
        action: 'time_entry.created',
        entity: 'TimeEntry',
      });
      expect(JSON.parse(log!.changes!)).toMatchObject({
        reason: 'Badge oublié',
      });
    });

    it('refuses a session overlapping another one (R-08), accepts one touching it', async () => {
      await add({
        clockIn: '2026-04-02T08:00:00Z',
        clockOut: '2026-04-02T12:00:00Z',
      }).expect(201);
      await add({
        clockIn: '2026-04-02T11:00:00Z',
        clockOut: '2026-04-02T13:00:00Z',
      }).expect(409);
      await add({
        clockIn: '2026-04-02T12:00:00Z',
        clockOut: '2026-04-02T13:00:00Z',
      }).expect(201);
    });

    it('keeps one of two overlapping sessions sent at the same time (R-08)', async () => {
      // Several rounds: without the lock, a single one often passes by luck.
      for (let round = 0; round < 10; round++) {
        const body = {
          clockIn: `2026-04-03T${10 + round}:00:00Z`,
          clockOut: `2026-04-03T${10 + round}:30:00Z`,
        };
        const statuses = (
          await Promise.all([1, 2, 3, 4, 5].map(() => add(body)))
        )
          .map((r) => r.status)
          .sort((a, b) => a - b);
        expect(statuses).toEqual([201, 409, 409, 409, 409]);
      }
    });

    it.each([
      [
        'an end before the start',
        '2026-04-04T10:00:00Z',
        '2026-04-04T09:00:00Z',
      ],
      ['more than 24 hours', '2026-04-04T10:00:00Z', '2026-04-05T10:01:00Z'],
      ['a future end', '2026-04-04T10:00:00Z', '2999-01-01T00:00:00Z'],
      ['a time without offset', '2026-04-04T10:00:00', '2026-04-04T11:00:00Z'],
      ['a missing end', '2026-04-04T10:00:00Z', undefined],
    ])('refuses %s', async (_case, clockIn, clockOut) => {
      await add({ clockIn, clockOut }).expect(400);
    });

    it('requires a reason, and a person of a led team', async () => {
      const hours = {
        clockIn: '2026-04-05T08:00:00Z',
        clockOut: '2026-04-05T09:00:00Z',
      };
      await add({ ...hours, reason: ' ' }).expect(400);
      await add({ ...hours, userId: outsider.id }).expect(403);
      await add({ ...hours, userId: manager.id }).expect(403);
      await add(hours, employee).expect(403);
    });
  });

  describe('while the person is being changed', () => {
    const hours = {
      clockIn: '2026-04-07T08:00:00Z',
      clockOut: '2026-04-07T09:00:00Z',
      reason: 'x',
    };
    const entriesOf = ({ id }: Person) =>
      db.orm.public.TimeEntry.where({ userId: id }).all();

    it('writes nothing for a deleted account', async () => {
      const person = await t.person();
      await t.team(manager, [person]);
      const deletion = (id: string) => (orm: typeof db.orm.public) =>
        orm.User.where({ id }).updateAndCount({
          deletedAt: new Date().toISOString(),
        });

      const clockIn = await t.whileChanging(
        person,
        deletion(person.id),
        t.call('post', '/time-entries/clock-in', person),
      );
      expect(clockIn.status).toBe(404);

      await db.orm.public.User.where({ id: person.id }).update({
        deletedAt: null,
      });
      const added = await t.whileChanging(
        person,
        deletion(person.id),
        add({ userId: person.id, ...hours }),
      );
      expect(added.status).toBe(404);
      expect(await entriesOf(person)).toEqual([]);
    });

    it('writes nothing for someone who just left the team', async () => {
      const person = await t.person();
      await t.team(manager, [person]);
      const added = await t.whileChanging(
        person,
        (orm) => orm.TeamMember.where({ userId: person.id }).deleteAndCount(),
        add({ userId: person.id, ...hours }),
      );
      expect(added.status).toBe(403);
      expect(await entriesOf(person)).toEqual([]);
    });
  });

  describe('correction by a manager', () => {
    it('closes a forgotten session and keeps the previous times in the log', async () => {
      const open = await entry(colleague, '2026-05-04T07:00:00Z', null);
      const res = await t
        .call('patch', `/time-entries/${open.id}`, manager)
        .send({
          clockIn: '2026-05-04T07:00:00Z',
          clockOut: '2026-05-04T15:00:00Z',
          reason: 'Départ oublié',
        })
        .expect(200);
      expect(res.body).toMatchObject({
        id: open.id,
        durationMinutes: 480,
        source: 'correction',
        suspicious: false,
      });
      const log = await db.orm.public.AuditLog.where({
        entityId: open.id,
      }).first();
      expect(JSON.parse(log!.changes!)).toEqual({
        before: { clockIn: '2026-05-04T07:00:00.000Z', clockOut: null },
        after: {
          clockIn: '2026-05-04T07:00:00.000Z',
          clockOut: '2026-05-04T15:00:00.000Z',
        },
        reason: 'Départ oublié',
      });
    });

    it('never loses a clock-out sent at the same time', async () => {
      for (let round = 0; round < 15; round++) {
        const person = await t.person();
        await t.team(manager, [person]);
        const start = new Date(Date.now() - 3_600_000).toISOString();
        const open = await entry(person, start, null);
        const [out, corrected] = await Promise.all([
          t.call('post', '/time-entries/clock-out', person),
          t.call('patch', `/time-entries/${open.id}`, manager).send({
            clockIn: start,
            clockOut: new Date(Date.now() - 1_800_000).toISOString(),
            reason: 'Départ oublié',
          }),
        ]);
        expect(corrected.status).toBe(200);
        const log = await db.orm.public.AuditLog.where({
          entityId: open.id,
        }).first();
        const { before } = JSON.parse(log!.changes!) as {
          before: { clockOut: string | null };
        };
        // Either the clock-out came first and is in the log, or it was refused.
        expect([out.status, before.clockOut]).toEqual(
          before.clockOut ? [200, out.body.clockOut] : [409, null],
        );
      }
    });

    it('lets two managers correct each other at the same time', async () => {
      const other = await t.person('manager');
      await t.team(manager, [other]);
      await t.team(other, [manager]);
      const correct = (by: Person, who: Person, hour: number) =>
        add(
          {
            userId: who.id,
            clockIn: `2026-04-06T${hour}:00:00Z`,
            clockOut: `2026-04-06T${hour}:30:00Z`,
          },
          by,
        ).then((r) => r.status);
      for (let hour = 10; hour < 20; hour++) {
        expect(
          await Promise.all([
            correct(manager, other, hour),
            correct(other, manager, hour),
          ]),
        ).toEqual([201, 201]);
      }
    });

    it('is refused to an employee', async () => {
      const own = await entry(
        employee,
        '2026-05-06T08:00:00Z',
        '2026-05-06T09:00:00Z',
      );
      await t
        .call('patch', `/time-entries/${own.id}`, employee)
        .send({
          clockIn: '2026-05-06T07:00:00Z',
          clockOut: '2026-05-06T09:00:00Z',
          reason: 'x',
        })
        .expect(403);
      await t
        .call('patch', `/time-entries/${own.id}/verify`, employee)
        .expect(403);
    });

    it('is refused outside the led teams and on an unknown entry', async () => {
      const foreign = await entry(
        outsider,
        '2026-05-05T08:00:00Z',
        '2026-05-05T09:00:00Z',
      );
      const body = {
        clockIn: '2026-05-05T08:00:00Z',
        clockOut: '2026-05-05T10:00:00Z',
        reason: 'x',
      };
      await t
        .call('patch', `/time-entries/${foreign.id}`, manager)
        .send(body)
        .expect(403);
      await t
        .call('patch', `/time-entries/${randomUUID()}`, manager)
        .send(body)
        .expect(404);
    });
  });

  describe('confirmation of a long session (R-07)', () => {
    it('clears the suspicion', async () => {
      const long = await entry(
        employee,
        '2026-05-11T06:00:00Z',
        '2026-05-11T19:00:00Z',
      );
      const res = await t
        .call('patch', `/time-entries/${long.id}/verify`, manager)
        .expect(200);
      expect(res.body).toMatchObject({ verified: true, suspicious: false });
      // Confirming again changes nothing, so it is not logged twice.
      await t
        .call('patch', `/time-entries/${long.id}/verify`, manager)
        .expect(200);
      expect(
        await db.orm.public.AuditLog.where({ entityId: long.id }).all(),
      ).toHaveLength(1);
      await t
        .call('patch', `/time-entries/${long.id}/verify`, otherManager)
        .expect(403);
    });

    it('is refused while the session is open', async () => {
      const open = await entry(employee, '2026-05-12T06:00:00Z', null);
      await t
        .call('patch', `/time-entries/${open.id}/verify`, manager)
        .expect(409);
    });
  });
});
