import { randomUUID } from 'node:crypto';
import { db } from '../src/prisma/db.js';
import { startApp, type Person, type TestApp } from './helpers.js';

describe('teams (e2e)', () => {
  let t: TestApp;
  let manager: Person;
  let otherManager: Person;
  let employee: Person;
  let outsider: Person;

  beforeAll(async () => {
    t = await startApp();
    manager = await t.person('manager');
    otherManager = await t.person('manager');
    employee = await t.person('employee');
    outsider = await t.person('employee');
  });
  afterAll(() => t?.stop());

  const name = () => `E2E ${randomUUID()}`;
  const create = (body: object = {}) =>
    t.call('post', '/teams', manager).send({ name: name(), ...body });

  it('creates a team led by its author', async () => {
    const res = await create({ description: 'Logistique' }).expect(201);
    expect(res.body).toMatchObject({
      description: 'Logistique',
      manager: { id: manager.id },
      memberCount: 0,
      members: [],
    });
  });

  it('refuses a name already taken and a lead who is not a manager', async () => {
    const taken = name();
    await create({ name: taken }).expect(201);
    await create({ name: taken }).expect(409);
    await create({ managerId: employee.id }).expect(400);
    await create({ managerId: randomUUID() }).expect(400);
  });

  it('adds then removes a member', async () => {
    const { body: team } = await create();
    const members = `/teams/${team.id}/members`;
    const added = await t
      .call('post', members, manager)
      .send({ userId: employee.id })
      .expect(201);
    expect(added.body.memberCount).toBe(1);
    expect(added.body.members[0]).toMatchObject({ id: employee.id });

    await t
      .call('post', members, manager)
      .send({ userId: employee.id })
      .expect(409);
    await t
      .call('post', members, manager)
      .send({ userId: manager.id })
      .expect(409);
    await t
      .call('post', members, manager)
      .send({ userId: randomUUID() })
      .expect(404);

    const member = `${members}/${employee.id}`;
    await t.call('delete', member, manager).expect(204);
    await t.call('delete', member, manager).expect(404);
  });

  it('shows a team to its manager and members only', async () => {
    const team = await t.team(manager, [employee]);
    const path = `/teams/${team.id}`;
    await t.call('get', path, manager).expect(200);
    await t.call('get', path, employee).expect(200);
    await t.call('get', path, outsider).expect(403);
    await t.call('get', path, otherManager).expect(403);

    const mine = await t.call('get', '/teams', employee).expect(200);
    expect(mine.body).toMatchObject({
      data: [{ id: team.id, memberCount: 1, manager: { id: manager.id } }],
      meta: { page: 1, pageSize: 20, total: 1 },
    });
    const none = await t.call('get', '/teams', outsider).expect(200);
    expect(none.body.data).toEqual([]);
  });

  it('is changed by its own manager only', async () => {
    const team = await t.team(manager, [employee]);
    const path = `/teams/${team.id}`;
    await t
      .call('patch', path, otherManager)
      .send({ name: name() })
      .expect(403);
    await t.call('delete', path, otherManager).expect(403);
    await t
      .call('post', `${path}/members`, otherManager)
      .send({ userId: outsider.id })
      .expect(403);
    await t
      .call('delete', `${path}/members/${employee.id}`, otherManager)
      .expect(403);

    const res = await t
      .call('patch', path, manager)
      .send({ description: 'Nouvelle', managerId: otherManager.id })
      .expect(200);
    expect(res.body).toMatchObject({
      description: 'Nouvelle',
      manager: { id: otherManager.id },
    });
    await t.call('patch', path, manager).send({}).expect(403);
  });

  it('no longer counts a member who becomes the manager', async () => {
    const team = await t.team(manager, [employee]);
    const promoted = await t.person('manager');
    const path = `/teams/${team.id}`;
    await t
      .call('post', `${path}/members`, manager)
      .send({ userId: promoted.id })
      .expect(201);
    const res = await t
      .call('patch', path, manager)
      .send({ managerId: promoted.id })
      .expect(200);
    expect(res.body.manager.id).toBe(promoted.id);
    expect(res.body.members.map((m: Person) => m.id)).toEqual([employee.id]);
  });

  it('keeps a new manager when the team is renamed at the same time', async () => {
    for (let round = 0; round < 10; round++) {
      const team = await t.team(manager);
      const change = (body: object) =>
        t
          .call('patch', `/teams/${team.id}`, manager)
          .send(body)
          .then((r) => r.status);
      const [handedOver] = await Promise.all([
        change({ managerId: otherManager.id }),
        change({ name: name() }),
        change({ description: 'Nouvelle' }),
      ]);
      expect(handedOver).toBe(200);
      expect(await db.orm.public.Team.first({ id: team.id })).toMatchObject({
        managerId: otherManager.id,
      });
    }
  });

  it('is handed over once, even by two transfers at the same time', async () => {
    const third = await t.person('manager');
    for (let round = 0; round < 10; round++) {
      const team = await t.team(manager);
      const handOver = (to: Person) =>
        t
          .call('patch', `/teams/${team.id}`, manager)
          .send({ managerId: to.id })
          .then((r) => r.status);
      const statuses = await Promise.all([
        handOver(otherManager),
        handOver(third),
      ]);
      expect(statuses.sort((a, b) => a - b)).toEqual([200, 403]);
    }
  });

  it('leaves a trace of who joins, leaves and leads a team', async () => {
    const team = await t.team(manager);
    const path = `/teams/${team.id}`;
    await t
      .call('post', `${path}/members`, manager)
      .send({ userId: employee.id })
      .expect(201);
    await t
      .call('delete', `${path}/members/${employee.id}`, manager)
      .expect(204);
    await t
      .call('patch', path, manager)
      .send({ managerId: otherManager.id })
      .expect(200);
    await t.call('delete', path, otherManager).expect(204);

    const log = await db.orm.public.AuditLog.where({ entityId: team.id })
      .orderBy((a) => a.createdAt.asc())
      .all();
    expect(
      log.map((a) => [a.actorId, a.action, JSON.parse(a.changes!) as unknown]),
    ).toEqual([
      [manager.id, 'team.member_added', { userId: employee.id }],
      [manager.id, 'team.member_removed', { userId: employee.id }],
      [
        manager.id,
        'team.manager_changed',
        { before: manager.id, after: otherManager.id },
      ],
      [otherManager.id, 'team.deleted', { managerId: otherManager.id }],
    ]);
  });

  it('deletes a team without deleting its members', async () => {
    const team = await t.team(manager, [employee]);
    await t.call('delete', `/teams/${team.id}`, manager).expect(204);
    await t.call('get', `/teams/${team.id}`, manager).expect(404);
    await t.call('get', `/users/${employee.id}`, manager).expect(200);
  });
});
