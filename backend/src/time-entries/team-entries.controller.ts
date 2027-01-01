import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Roles, Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { ListTeamEntriesQueryDto } from './dto/list-team-entries-query.dto.js';
import { CreateEntryDto, UpdateEntryDto } from './dto/write-entry.dto.js';
import { TeamEntriesService } from './team-entries.service.js';

@Roles(['manager'])
@Controller('time-entries')
export class TeamEntriesController {
  constructor(private readonly teamEntries: TeamEntriesService) {}

  @Get()
  list(
    @Session() { user }: UserSession,
    @Query() query: ListTeamEntriesQueryDto,
  ) {
    return this.teamEntries.list(user.id, query);
  }

  @Post()
  create(@Session() { user }: UserSession, @Body() dto: CreateEntryDto) {
    return this.teamEntries.create(user.id, dto);
  }

  @Patch(':id')
  update(
    @Session() { user }: UserSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEntryDto,
  ) {
    return this.teamEntries.update(user.id, id, dto);
  }

  @Patch(':id/verify')
  verify(
    @Session() { user }: UserSession,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.teamEntries.verify(user.id, id);
  }
}
