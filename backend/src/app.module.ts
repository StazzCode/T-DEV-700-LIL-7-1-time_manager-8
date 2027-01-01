import { Module, ValidationPipe } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { AuthModule } from '@thallesp/nestjs-better-auth';
import { auth } from './auth/auth.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { UsersModule } from './users/users.module.js';
import { TeamsModule } from './teams/teams.module.js';
import { TimeEntriesModule } from './time-entries/time-entries.module.js';
import { CorrectionsModule } from './corrections/corrections.module.js';
import { ReportsModule } from './reports/reports.module.js';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';

@Module({
  imports: [
    AuthModule.forRoot({ auth }),
    PrismaModule,
    UsersModule,
    TeamsModule,
    TimeEntriesModule,
    CorrectionsModule,
    ReportsModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    // Validates every DTO (body and query). Unknown fields are dropped, not rejected.
    // Registered here rather than in main.ts so that e2e tests run with it.
    {
      provide: APP_PIPE,
      useValue: new ValidationPipe({ whitelist: true, transform: true }),
    },
  ],
})
export class AppModule {}
