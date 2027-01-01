import { randomUUID } from 'node:crypto';
import { startApp, type Person, type TestApp } from './helpers.js';

type Method = 'get' | 'post' | 'patch' | 'delete';

const ID = randomUUID();
const READ: [Method, string][] = [
  ['get', '/users'],
  ['get', `/users/${ID}`],
  ['get', '/teams'],
  ['get', `/teams/${ID}`],
];
const MANAGER_ONLY: [Method, string][] = [
  ['post', '/users'],
  ['patch', `/users/${ID}`],
  ['delete', `/users/${ID}`],
  ['post', `/users/${ID}/reset-password`],
  ['post', '/teams'],
  ['patch', `/teams/${ID}`],
  ['delete', `/teams/${ID}`],
  ['post', `/teams/${ID}/members`],
  ['delete', `/teams/${ID}/members/${ID}`],
];

// Who can reach which route: session required everywhere, writes for managers only.
// What each route does once reached is covered by the spec of its module.
describe('access control (e2e)', () => {
  let t: TestApp;
  let employee: Person;
  let manager: Person;

  beforeAll(async () => {
    t = await startApp();
    employee = await t.person('employee');
    manager = await t.person('manager');
  });
  afterAll(() => t?.stop());

  it('refuses public sign-up', async () => {
    await t
      .call('post', '/auth/sign-up/email')
      .send({
        email: `e2e.${randomUUID()}@trinity-market.example`,
        password: 'e2e-password-123',
        name: 'Intruder',
      })
      .expect(400);
  });

  it.each([...READ, ...MANAGER_ONLY])(
    'anonymous: %s %s is 401',
    async (method, path) => {
      await t.call(method, path).expect(401);
    },
  );

  it.each(['/users', '/teams'])('employee: get %s is 200', async (path) => {
    await t.call('get', path, employee).expect(200);
  });

  it.each(MANAGER_ONLY)('employee: %s %s is 403', async (method, path) => {
    await t.call(method, path, employee).expect(403);
  });

  it.each(MANAGER_ONLY)(
    'manager: %s %s passes the role check',
    async (method, path) => {
      const { status } = await t.call(method, path, manager).send({});
      expect([400, 404]).toContain(status);
    },
  );
});
