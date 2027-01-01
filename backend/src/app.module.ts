import { Module } from '@nestjs/common';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { LoggerModule } from 'nestjs-pino';
import { auth } from './auth/auth.js';
import {
  authRequestLogger,
  httpLoggerOptions,
} from './logging/logger.config.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { UsersModule } from './users/users.module.js';
import { TeamsModule } from './teams/teams.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

const httpLogger = httpLoggerOptions();

@Module({
  imports: [
    LoggerModule.forRoot({ pinoHttp: httpLogger }),
    AuthModule.forRoot({ auth, middleware: authRequestLogger(httpLogger) }),
    PrismaModule,
    UsersModule,
    TeamsModule,
  ],
  controllers: [AppController],
  providers: [AppService],
})
export class AppModule {}
