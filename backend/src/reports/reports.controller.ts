import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { Roles, Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ReportQueryDto } from './dto/report-query.dto.js';
import { ReportsService } from './reports.service.js';

@Controller('reports')
export class ReportsController {
  constructor(private readonly reports: ReportsService) {}

  @Get('me')
  mine(@Session() { user }: UserSession, @Query() query: ReportQueryDto) {
    return this.reports.forUser(user.id, user.id, query);
  }

  @Get('users/:id')
  user(
    @Session() { user }: UserSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ReportQueryDto,
  ) {
    return this.reports.forUser(user.id, id, query);
  }

  @Roles(['manager'])
  @Get('teams/:id')
  team(
    @Session() { user }: UserSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ReportQueryDto,
  ) {
    return this.reports.forTeam(user.id, id, query);
  }
}
