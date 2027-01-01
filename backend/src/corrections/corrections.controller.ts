import {
  Body,
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Roles, Session, type UserSession } from '@thallesp/nestjs-better-auth';
import { CorrectionsService } from './corrections.service.js';
import { CreateCorrectionDto } from './dto/create-correction.dto.js';
import { ListCorrectionsQueryDto } from './dto/list-corrections-query.dto.js';
import { ReviewCorrectionDto } from './dto/review-correction.dto.js';

@Controller('corrections')
export class CorrectionsController {
  constructor(private readonly corrections: CorrectionsService) {}

  @Get()
  list(
    @Session() { user }: UserSession,
    @Query() query: ListCorrectionsQueryDto,
  ) {
    if (query.scope === 'team' && user.role !== 'manager') {
      throw new ForbiddenException('Réservé aux managers.');
    }
    return this.corrections.list(user.id, query);
  }

  @Post()
  create(@Session() { user }: UserSession, @Body() dto: CreateCorrectionDto) {
    return this.corrections.create(user.id, dto);
  }

  @Roles(['manager'])
  @Patch(':id')
  review(
    @Session() { user }: UserSession,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReviewCorrectionDto,
  ) {
    return this.corrections.review(user.id, id, dto);
  }
}
