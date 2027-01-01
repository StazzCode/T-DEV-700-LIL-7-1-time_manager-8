import {
  Controller,
  Get,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Logger, LoggerModule } from 'nestjs-pino';
import type { Request, Response } from 'express';
import request from 'supertest';
import { authRequestLogger, httpLoggerOptions } from './logger.config.js';

@Controller()
class ProbeController {
  @Get('ok')
  ok() {
    return 'ok';
  }
  @Get('missing')
  missing() {
    throw new NotFoundException();
  }
  @Get('broken')
  broken() {
    throw new InternalServerErrorException();
  }
  @Get('duplicate')
  duplicate() {
    throw Object.assign(new Error('duplicate key'), {
      code: '23505',
      detail: 'Key (email)=(ada@example.com) already exists.',
    });
  }
}

describe('HTTP logs', () => {
  const lines: string[] = [];
  let app: INestApplication;

  beforeAll(async () => {
    const stream = { write: (line: string) => void lines.push(line) };
    const options = httpLoggerOptions({ NODE_ENV: 'production' }, stream);
    const moduleRef = await Test.createTestingModule({
      imports: [LoggerModule.forRoot({ pinoHttp: options })],
      controllers: [ProbeController],
    }).compile();
    app = moduleRef.createNestApplication();
    // Same position as Better Auth: answers before the Nest middlewares.
    const logAuth = authRequestLogger(options);
    app.use('/auth', (req: Request, res: Response) =>
      logAuth(req, res, () => void res.end()),
    );
    app.use('/auth-down', (req: Request, res: Response) =>
      logAuth(req, res, () => Promise.reject(new Error('database down'))),
    );
    app.useLogger(app.get(Logger));
    await app.init();
  });

  beforeEach(() => {
    lines.length = 0;
  });

  afterAll(async () => {
    await app.close();
  });

  const only = () => {
    expect(lines).toHaveLength(1);
    return JSON.parse(lines[0]) as Record<string, unknown>;
  };

  it('writes one JSON line per request', async () => {
    await request(app.getHttpServer()).get('/ok').expect(200);
    expect(only()).toMatchObject({
      level: 'info',
      message: 'request completed',
      req: { method: 'GET', path: '/ok' },
      res: { statusCode: 200 },
    });
  });

  it('never logs cookies, tokens or the query string', async () => {
    await request(app.getHttpServer())
      .get('/ok?code=secret-code')
      .set('Cookie', 'session=secret-cookie')
      .set('Authorization', 'Bearer secret-token')
      .expect(200);
    only();
    expect(lines[0]).not.toContain('secret');
  });

  it.each([
    ['/missing', 404, 'warn'],
    ['/broken', 500, 'error'],
  ])('%s (%i) is logged as %s', async (path, status, level) => {
    await request(app.getHttpServer()).get(path).expect(status);
    expect(only()).toMatchObject({ level, res: { statusCode: status } });
  });

  it('logs the routes answered by Better Auth, once', async () => {
    await request(app.getHttpServer()).get('/auth').expect(200);
    expect(only()).toMatchObject({ res: { statusCode: 200 } });
  });

  it('answers 500 when Better Auth fails, without an unhandled rejection', async () => {
    await request(app.getHttpServer()).get('/auth-down').expect(500);
    expect(lines.some((line) => line.includes('database down'))).toBe(true);
  });

  it('keeps the row values of database errors out of the logs', async () => {
    await request(app.getHttpServer()).get('/duplicate').expect(500);
    expect(lines.join()).toContain('23505');
    expect(lines.join()).not.toContain('ada@example.com');
  });

  it.each([
    [{ NODE_ENV: 'test' }, 'silent'],
    [{}, 'info'],
    [{ LOG_LEVEL: 'debug' }, 'debug'],
  ])('level with %o is %s', (env, level) => {
    expect(httpLoggerOptions(env).logger?.level).toBe(level);
  });
});
