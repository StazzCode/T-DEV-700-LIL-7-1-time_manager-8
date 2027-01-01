import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { pino } from 'pino';
import type { DestinationStream } from 'pino';
import { pinoHttp } from 'pino-http';
import type { Options } from 'pino-http';

/** PostgreSQL errors carry row values in `detail` and `parameters`: keep them out. */
const errorFields = (err: Error & { code?: unknown }) => ({
  type: err.name,
  message: err.message,
  code: err.code,
  stack: err.stack,
});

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
  const serializers = { err: errorFields };
  const logger =
    env['NODE_ENV'] === 'production'
      ? pino(
          {
            level,
            messageKey,
            serializers,
            formatters: { level: (l) => ({ level: l }) },
          },
          stream ?? pino.destination(1),
        )
      : pino({
          level,
          messageKey,
          serializers,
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
      err: errorFields,
    },
  };
}

/**
 * Better Auth answers its own routes before any Nest middleware runs, LoggerModule
 * included: this one goes in the `middleware` option of AuthModule.
 */
export const authRequestLogger = (options: Options) => {
  const log = pinoHttp(options);
  return (
    req: IncomingMessage,
    res: ServerResponse,
    next: () => unknown,
  ): unknown => {
    log(req, res);
    // Returned, not awaited by pino-http: a rejection (database down) must reach
    // Express, otherwise it is unhandled and stops the process.
    return next();
  };
};
