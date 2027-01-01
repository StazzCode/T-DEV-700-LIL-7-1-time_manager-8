import {
  BadRequestException,
  Controller,
  DefaultValuePipe,
  Get,
  HttpCode,
  ParseIntPipe,
  Post,
  Query,
} from '@nestjs/common';
import { Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { TimeEntriesService } from './time-entries.service.js';

@Controller()
export class TimeEntriesController {
  constructor(private readonly timeEntries: TimeEntriesService) {}

  @Post('time-entries/clock-in')
  clockIn(@Session() session: UserSession) {
    return this.timeEntries.clockIn(session.user.id);
  }

  @Post('time-entries/clock-out')
  @HttpCode(200)
  clockOut(@Session() session: UserSession) {
    return this.timeEntries.clockOut(session.user.id);
  }

  @Get('time-entries/current')
  current(@Session() session: UserSession) {
    return this.timeEntries.current(session.user.id);
  }

  @Get('me/time-entries')
  history(
    @Session() session: UserSession,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('pageSize', new DefaultValuePipe(20), ParseIntPipe) pageSize: number,
  ) {
    if (page < 1 || page > 100_000 || pageSize < 1 || pageSize > 100) {
      throw new BadRequestException(
        'page entre 1 et 100000, pageSize entre 1 et 100.',
      );
    }
    return this.timeEntries.history(session.user.id, page, pageSize);
  }
}
