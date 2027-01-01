import { db } from '../src/prisma/db.js';
import { startApp, type Person, type TestApp } from './helpers.js';

describe('reports (e2e)', () => {
  const period = 'from=2026-01-05&to=2026-01-11'; // 2026-W02, Paris at UTC+1
  let t: TestApp;
  let manager: Person;
  let otherManager: Person;
  let employee: Person;
  let partTime: Person;
  let teamId: string;

  beforeAll(async () => {
    t = await startApp();
    manager = await t.person('manager');
    otherManager = await t.person('manager');
    employee = await t.person('employee', { lastName: 'Alpha' });
    partTime = await t.person('employee', { lastName: 'Beta' });
    teamId = (await t.team(manager, [employee, partTime])).id;

    const orm = db.orm.public;
    await orm.User.where({ id: partTime.id }).update({ weeklyHours: 7 });
    await orm.WorkSchedule.create({
      userId: partTime.id,
      weekday: 1,
      startTime: '10:00',
      endTime: '17:00',
    });
    const entry = (user: Person, clockIn: string, clockOut: string) =>
      orm.TimeEntry.create({ userId: user.id, clockIn, clockOut });
    for (const day of ['05', '06', '07', '08', '09']) {
      await entry(
        employee,
        `2026-01-${day}T08:00:00Z`,
        `2026-01-${day}T16:00:00Z`,
      );
    }
    await entry(partTime, '2026-01-05T09:00:00Z', '2026-01-05T16:00:00Z');
    // Outside the period.
    await entry(partTime, '2026-01-12T09:00:00Z', '2026-01-12T10:00:00Z');
  });
  afterAll(() => t?.stop());

  it('gives an employee their own report', async () => {
    const res = await t
      .call('get', `/reports/me?${period}`, employee)
      .expect(200);
    expect(res.body).toMatchObject({
      user: { id: employee.id },
      weeklyHours: 35,
      from: '2026-01-05',
      to: '2026-01-11',
      totalMinutes: 2400,
      weekly: [
        {
          week: '2026-W02',
          minutes: 2400,
          contractGapMinutes: 300,
          complete: true,
        },
      ],
      punctuality: { onTime: 5, worked: 5 },
      alerts: [],
      suspiciousCount: 0,
    });
    expect(res.body.daily).toHaveLength(7);
  });

  it('defaults to the current week', async () => {
    const res = await t.call('get', '/reports/me', employee).expect(200);
    expect(res.body.daily).toHaveLength(7);
    expect(res.body.weekly).toHaveLength(1);
    expect(res.body.weekly[0].complete).toBe(false);
  });

  it('opens a person to themselves and their manager only', async () => {
    const path = `/reports/users/${employee.id}?${period}`;
    await t.call('get', path, employee).expect(200);
    await t.call('get', path, manager).expect(200);
    await t.call('get', path, partTime).expect(403);
    await t.call('get', path, otherManager).expect(403);
    await t.call('get', path).expect(401);
  });

  it('sums up a team, each member with their own contract and schedule', async () => {
    const res = await t
      .call('get', `/reports/teams/${teamId}?${period}`, manager)
      .expect(200);
    expect(res.body).toMatchObject({
      team: { id: teamId },
      totalMinutes: 2820,
      averageDailyMinutes: 282, // 2820 / (2 members x 5 working days)
      averageWeeklyMinutes: 1410,
      punctuality: { onTime: 6, worked: 6 },
      alertCount: 0,
      suspiciousCount: 0,
      members: [
        {
          user: { id: employee.id },
          totalMinutes: 2400,
          contractGapMinutes: 300,
        },
        {
          user: { id: partTime.id },
          weeklyHours: 7,
          totalMinutes: 420,
          contractGapMinutes: 0,
          punctuality: { onTime: 1, worked: 1 },
        },
      ],
    });
    expect(res.body.daily[0]).toEqual({ date: '2026-01-05', minutes: 900 });
  });

  it('ignores the weeks before someone arrived', async () => {
    const newcomer = await t.person();
    const res = await t
      .call('get', '/reports/me?from=2026-01-05&to=2026-01-18', newcomer)
      .expect(200);
    expect(
      res.body.weekly.map(
        (w: { contractGapMinutes: number | null }) => w.contractGapMinutes,
      ),
    ).toEqual([null, null]);
    // The first entry counts as an arrival: accounts can be created after it.
    const veteran = await t
      .call('get', '/reports/me?from=2026-01-05&to=2026-01-18', partTime)
      .expect(200);
    expect(veteran.body.weekly[1].contractGapMinutes).toBe(60 - 420);
  });

  it('has no daily average over a weekend', async () => {
    const res = await t
      .call(
        'get',
        `/reports/teams/${teamId}?from=2026-01-10&to=2026-01-11`,
        manager,
      )
      .expect(200);
    expect(res.body.averageDailyMinutes).toBeNull();
  });

  it('answers for a team without members', async () => {
    const empty = await t.team(manager);
    const res = await t
      .call('get', `/reports/teams/${empty.id}?${period}`, manager)
      .expect(200);
    expect(res.body).toMatchObject({
      totalMinutes: 0,
      averageDailyMinutes: 0,
      members: [],
    });
  });

  it('opens a team to its manager only', async () => {
    const path = `/reports/teams/${teamId}`;
    await t.call('get', path, otherManager).expect(403);
    await t.call('get', path, employee).expect(403);
  });

  it.each([
    'from=2026-01-05',
    'from=2026-01-05&to=2026-01-04',
    'from=2025-01-01&to=2026-01-02',
    'from=x&to=y',
  ])('refuses %s', async (query) => {
    await t.call('get', `/reports/me?${query}`, employee).expect(400);
  });
});
