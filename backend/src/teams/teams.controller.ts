import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Roles, Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { PaginationQueryDto } from '../common/pagination-query.dto.js';
import { AddMemberDto } from './dto/add-member.dto.js';
import { CreateTeamDto } from './dto/create-team.dto.js';
import { UpdateTeamDto } from './dto/update-team.dto.js';
import { TeamsService } from './teams.service.js';

@Controller('teams')
export class TeamsController {
  constructor(private readonly teamsService: TeamsService) {}

  @Get()
  findAll(
    @Session() { user }: UserSession,
    @Query() query: PaginationQueryDto,
  ) {
    return this.teamsService.findAll(user.id, query);
  }

  @Roles(['manager'])
  @Post()
  create(@Session() { user }: UserSession, @Body() dto: CreateTeamDto) {
    return this.teamsService.create(user.id, dto);
  }

  @Get(':id')
  findOne(
    @Session() { user }: UserSession,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.teamsService.findOne(user.id, id);
  }

  @Roles(['manager'])
  @Patch(':id')
  update(
    @Session() { user }: UserSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateTeamDto,
  ) {
    return this.teamsService.update(user.id, id, dto);
  }

  @Roles(['manager'])
  @Delete(':id')
  @HttpCode(204)
  remove(
    @Session() { user }: UserSession,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.teamsService.remove(user.id, id);
  }

  @Roles(['manager'])
  @Post(':id/members')
  addMember(
    @Session() { user }: UserSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() { userId }: AddMemberDto,
  ) {
    return this.teamsService.addMember(user.id, id, userId);
  }

  @Roles(['manager'])
  @Delete(':id/members/:userId')
  @HttpCode(204)
  removeMember(
    @Session() { user }: UserSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('userId', ParseUUIDPipe) userId: string,
  ) {
    return this.teamsService.removeMember(user.id, id, userId);
  }
}
