import { randomUUID } from 'node:crypto';
import { PASSWORD, startApp, type Person, type TestApp } from './helpers.js';
import { db } from '../src/prisma/db.js';

const newEmail = () => `E2E.${randomUUID()}@trinity-market.example`;

describe('users (e2e)', () => {
  let t: TestApp;
  let manager: Person;
  let employee: Person;
  let colleague: Person;
  let stranger: Person;

  beforeAll(async () => {
    t = await startApp();
    manager = await t.person('manager', { lastName: 'Chef' });
    employee = await t.person('employee');
    colleague = await t.person('employee');
    stranger = await t.person('employee');
    await t.team(manager, [employee, colleague]);
  });
  afterAll(() => t?.stop());

  const create = async (body: object = {}) => {
    const res = await t.call('post', '/users', manager).send({
      email: newEmail(),
      firstName: 'Ada',
      lastName: 'Byron',
      ...body,
    });
    if (res.status === 201) t.track(res.body.id);
    return res;
  };

  describe('creation', () => {
    it('stores the user and returns a password that works once signed in', async () => {
      const email = newEmail();
      const res = await create({ email, weeklyHours: 28 });
      expect(res.status).toBe(201);
      expect(res.body).toMatchObject({
        email: email.toLowerCase(),
        firstName: 'Ada',
        lastName: 'Byron',
        role: 'employee',
        phone: null,
        weeklyHours: 28,
      });

      const cookie = await t.signIn(email, res.body.temporaryPassword);
      const me = await t
        .call('get', `/users/${res.body.id}`, { cookie })
        .expect(200);
      expect(me.body).toMatchObject({ id: res.body.id, weeklyHours: 28 });
      expect(me.body).not.toHaveProperty('temporaryPassword');
    });

    it('refuses an email already used, whatever its case', async () => {
      const email = newEmail();
      expect((await create({ email })).status).toBe(201);
      expect((await create({ email: email.toUpperCase() })).status).toBe(409);
    });

    it.each([
      { email: 'not-an-email' },
      { firstName: '   ' },
      { role: 'admin' },
      { weeklyHours: 49 },
    ])('refuses %j', async (body) => {
      expect((await create(body)).status).toBe(400);
    });
  });

  describe('reading', () => {
    it('lets a manager search the whole directory, paginated', async () => {
      const lastName = `Zz${randomUUID().slice(0, 8)}`;
      await create({ firstName: 'Beth', lastName });
      await create({ firstName: 'Alan', lastName });

      const res = await t
        .call('get', `/users?q=${lastName.toLowerCase()}&pageSize=1`, manager)
        .expect(200);
      expect(res.body.meta).toEqual({ page: 1, pageSize: 1, total: 2 });
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0]).toMatchObject({
        firstName: 'Alan',
        phone: null,
      });
    });

    it('takes % and _ literally in a search', async () => {
      const res = await t.call('get', '/users?q=%25', manager).expect(200);
      expect(res.body.meta.total).toBe(0);
    });

    it('ignores a NUL character, which the database cannot store', async () => {
      await t.call('get', '/users?q=%00', manager).expect(200);
      const { body } = await create({ firstName: 'A\u0000da' });
      expect(body.firstName).toBe('Ada');
    });

    it('shows an employee only the people of their teams, without private fields', async () => {
      const res = await t.call('get', '/users', employee).expect(200);
      expect(res.body.data.map((u: Person) => u.id).sort()).toEqual(
        [manager.id, employee.id, colleague.id].sort(),
      );
      for (const user of res.body.data) {
        expect(user).not.toHaveProperty('phone');
        expect(user).not.toHaveProperty('weeklyHours');
      }
    });

    it('lets an employee open a colleague but not a stranger', async () => {
      const res = await t
        .call('get', `/users/${colleague.id}`, employee)
        .expect(200);
      expect(res.body).not.toHaveProperty('weeklyHours');
      await t.call('get', `/users/${stranger.id}`, employee).expect(403);
    });

    it('answers 400 to a malformed id and 404 to an unknown one', async () => {
      await t.call('get', '/users/nope', manager).expect(400);
      await t.call('get', `/users/${randomUUID()}`, manager).expect(404);
    });
  });

  describe('update', () => {
    it('keeps the display name in sync', async () => {
      const { body } = await create();
      const res = await t
        .call('patch', `/users/${body.id}`, manager)
        .send({ lastName: 'Lovelace', phone: '+33600000000' })
        .expect(200);
      expect(res.body).toMatchObject({
        firstName: 'Ada',
        lastName: 'Lovelace',
        phone: '+33600000000',
      });
      const row = await db.orm.public.User.first({ id: body.id });
      expect(row?.name).toBe('Ada Lovelace');
    });

    it('accepts an empty change, refuses null where a value is required', async () => {
      const { body } = await create();
      const path = `/users/${body.id}`;
      await t.call('patch', path, manager).send({}).expect(200);
      await t
        .call('patch', path, manager)
        .send({ firstName: null })
        .expect(400);
      await t.call('patch', path, manager).send({ phone: null }).expect(200);
    });

    it('does not demote a manager who still leads a team, nor oneself', async () => {
      const admin = await t.person('manager');
      await t
        .call('patch', `/users/${manager.id}`, admin)
        .send({ role: 'employee' })
        .expect(409);
      await t
        .call('patch', `/users/${admin.id}`, admin)
        .send({ role: 'employee' })
        .expect(409);
    });
  });

  // What the audit log says about a person, in order.
  const logged = async (id: string) =>
    (
      await db.orm.public.AuditLog.where({ entityId: id })
        .orderBy((a) => a.createdAt.asc())
        .all()
    ).map((a) => ({
      actorId: a.actorId,
      action: a.action,
      changes: JSON.parse(a.changes!) as unknown,
    }));

  describe('sensitive changes', () => {
    it('leaves a trace of who did what, without personal data', async () => {
      const { body } = await create();
      const path = `/users/${body.id}`;
      await t.call('patch', path, manager).send({ lastName: 'Lovelace' });
      await t.call('patch', path, manager).send({ role: 'manager' });
      await t.call('patch', path, manager).send({ role: 'employee' });
      await t.call('post', `${path}/reset-password`, manager).expect(200);
      await t.call('delete', path, manager).expect(200);

      const by = { actorId: manager.id };
      expect(await logged(body.id)).toEqual([
        { ...by, action: 'user.created', changes: { role: 'employee' } },
        {
          ...by,
          action: 'user.role_changed',
          changes: { before: 'employee', after: 'manager' },
        },
        {
          ...by,
          action: 'user.role_changed',
          changes: { before: 'manager', after: 'employee' },
        },
        { ...by, action: 'user.password_reset', changes: {} },
        { ...by, action: 'user.deleted', changes: {} },
      ]);
    });

    it('never restores the identity of a person deleted at the same time', async () => {
      for (let round = 0; round < 20; round++) {
        const { body } = await create();
        const path = `/users/${body.id}`;
        await Promise.all([
          t.call('delete', path, manager).expect(200),
          ...[1, 2, 3, 4, 5].map(() =>
            t
              .call('patch', path, manager)
              .send({ lastName: 'Lovelace', phone: '+33600000000' })
              .then(() => undefined),
          ),
        ]);
        expect(await db.orm.public.User.first({ id: body.id })).toMatchObject({
          name: 'Compte supprimé',
          phone: null,
        });
      }
    });

    it('keeps one of two managers who demote each other', async () => {
      for (let round = 0; round < 5; round++) {
        const [a, b] = [await t.person('manager'), await t.person('manager')];
        const demote = (by: Person, who: Person) =>
          t
            .call('patch', `/users/${who.id}`, by)
            .send({ role: 'employee' })
            .then((r) => r.status);
        const statuses = await Promise.all([demote(a, b), demote(b, a)]);
        expect(statuses.sort((x, y) => x - y)).toEqual([200, 403]);
      }
    });

    it('does not let a password be cached', async () => {
      const created = await create();
      expect(created.headers['cache-control']).toBe('no-store');
      const reset = await t.call(
        'post',
        `/users/${created.body.id}/reset-password`,
        manager,
      );
      expect(reset.headers['cache-control']).toBe('no-store');
    });
  });

  describe('deletion', () => {
    it('anonymizes the account and ends its access', async () => {
      const leaver = await t.person('employee', { lastName: 'Partant' });
      const team = await t.team(manager, [leaver]);
      await t.call('delete', `/users/${leaver.id}`, manager).expect(200);

      await t.call('get', `/users/${leaver.id}`, manager).expect(404);
      await t.call('get', '/users', leaver).expect(401);
      await t
        .call('post', '/auth/sign-in/email')
        .send({ email: leaver.email, password: PASSWORD })
        .expect(401);

      const row = await db.orm.public.User.first({ id: leaver.id });
      expect(row?.deletedAt).not.toBeNull();
      expect(JSON.stringify(row)).not.toContain('Partant');
      expect(JSON.stringify(row)).not.toContain(leaver.email);
      const detail = await t.call('get', `/teams/${team.id}`, manager);
      expect(detail.body.members).toEqual([]);
    });

    it('erases what the person wrote, and keeps the hours', async () => {
      const leaver = await t.person();
      await t.team(manager, [leaver]);
      const ask = (day: string) =>
        t
          .call('post', '/corrections', leaver)
          .send({
            requestedClockIn: `${day}T08:00:00Z`,
            requestedClockOut: `${day}T12:00:00Z`,
            reason: 'Rendez-vous à l’hôpital',
          })
          .expect(201);
      const { body: done } = await ask('2026-03-02');
      await t
        .call('patch', `/corrections/${done.id}`, manager)
        .send({ status: 'approved', reviewComment: 'Bon rétablissement' })
        .expect(200);
      const { body: pending } = await ask('2026-03-03');
      await t.call('delete', `/users/${leaver.id}`, manager).expect(200);

      const orm = db.orm.public;
      const row = await orm.CorrectionRequest.first({ id: done.id });
      expect(row).toMatchObject({ reason: '', reviewComment: null });
      expect(await orm.CorrectionRequest.first({ id: pending.id })).toBeNull();
      const log = await orm.AuditLog.where({
        entityId: row!.timeEntryId!,
      }).first();
      expect(JSON.parse(log!.changes!)).toEqual({
        after: {
          clockIn: '2026-03-02T08:00:00.000Z',
          clockOut: '2026-03-02T12:00:00.000Z',
        },
        reason: null,
      });
    });

    it('waits for the person to clock out', async () => {
      const person = await t.person();
      await t.team(manager, [person]);
      await t.call('post', '/time-entries/clock-in', person).expect(201);
      await t.call('delete', `/users/${person.id}`, manager).expect(409);
      await t.call('post', '/time-entries/clock-out', person).expect(200);
      await t.call('delete', `/users/${person.id}`, manager).expect(200);
    });

    it('refuses to delete oneself or a manager who still leads a team', async () => {
      const admin = await t.person('manager');
      await t.call('delete', `/users/${admin.id}`, admin).expect(409);
      await t.call('delete', `/users/${manager.id}`, admin).expect(409);
    });
  });

  describe('password reset', () => {
    it('replaces the password and closes the sessions', async () => {
      const person = await t.person();
      const res = await t
        .call('post', `/users/${person.id}/reset-password`, manager)
        .expect(200);
      await t.call('get', '/users', person).expect(401);
      await t
        .call('post', '/auth/sign-in/email')
        .send({ email: person.email, password: PASSWORD })
        .expect(401);
      await t.signIn(person.email, res.body.temporaryPassword);
    });

    it('is refused on another manager', async () => {
      const other = await t.person('manager');
      await t
        .call('post', `/users/${other.id}/reset-password`, manager)
        .expect(403);
    });
  });
});
