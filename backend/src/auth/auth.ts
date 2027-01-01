import 'dotenv/config';
import { randomUUID } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { betterAuth } from 'better-auth';
import { Pool } from 'pg';

if (!process.env['BETTER_AUTH_SECRET']) {
  throw new Error('BETTER_AUTH_SECRET manquant dans backend/.env (openssl rand -base64 32)');
}

const logger = new Logger('BetterAuth');

const pool = new Pool({ connectionString: process.env['DATABASE_URL'] });
// Without a listener, losing an idle connection (database restart, Neon going to
// sleep) is an uncaught exception that stops the process.
pool.on('error', (err) => logger.error(err, 'Idle database connection lost'));

export const auth = betterAuth({
  basePath: '/api/v1/auth',
  database: pool,
  logger: {
    log: (level, message, ...args: unknown[]) => {
      const err = args.find((arg) => arg instanceof Error);
      const write = level === 'info' ? 'log' : level;
      if (err) logger[write]({ err }, message);
      else logger[write](message);
    },
  },
  // Accounts are created by managers, never through public sign-up.
  emailAndPassword: { enabled: true, disableSignUp: true },
  user: {
    modelName: 'User',
    additionalFields: {
      firstName: { type: 'string', input: false },
      lastName: { type: 'string', input: false },
      role: { type: 'string', input: false, defaultValue: 'employee' },
      weeklyHours: { type: 'number', input: false, defaultValue: 35 },
    },
  },
  session: { modelName: 'Session' },
  account: { modelName: 'Account' },
  verification: { modelName: 'Verification' },
  advanced: { database: { generateId: () => randomUUID() } },
});
