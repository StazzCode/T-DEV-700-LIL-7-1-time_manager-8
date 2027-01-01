import { randomUUID } from 'node:crypto';
import { pino } from 'pino';
import type { DestinationStream } from 'pino';
import { pinoHttp } from 'pino-http';
import type { Options } from 'pino-http';

/**
 * One JSON line per request in production, readable lines in development.
 * Only the fields listed here are logged: no cookie, no header, no body, and no
 * query string (OAuth callbacks carry a code there).
 */
export function httpLoggerOptions(
  env: NodeJS.ProcessEnv = process.env,
  stream?: DestinationStream,
): Options {
  const level =
    env['LOG_LEVEL'] || (env['NODE_ENV'] === 'test' ? 'silent' : 'info');
  // `message` and a textual `level` are what log viewers (Railway included) expect.
  const messageKey = 'message';
  const logger =
    env['NODE_ENV'] === 'production'
      ? pino(
          { level, messageKey, formatters: { level: (l) => ({ level: l }) } },
          stream ?? pino.destination(1),
        )
      : pino({
          level,
          messageKey,
          transport: {
            target: 'pino-pretty',
            options: { messageKey, singleLine: true },
          },
        });
  return {
    logger,
    genReqId: () => randomUUID(),
    customLogLevel: (_req, res, err) => {
      if (err || res.statusCode >= 500) return 'error';
      return res.statusCode >= 400 ? 'warn' : 'info';
    },
    serializers: {
      req: (req: { id: string; method: string; url: string }) => ({
        id: req.id,
        method: req.method,
        path: req.url.split('?')[0],
      }),
      res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
    },
  };
}

/**
 * Better Auth answers its own routes before any Nest middleware runs, LoggerModule
 * included: this one goes in the `middleware` option of AuthModule.
 */
export const authRequestLogger = (options: Options) => {
  const middleware = pinoHttp(options);
  return (...args: Parameters<typeof middleware>) => middleware(...args);
};
