import { Module } from '@nestjs/common';
import { TeamsModule } from '../teams/teams.module.js';
import { TeamEntriesController } from './team-entries.controller.js';
import { TeamEntriesService } from './team-entries.service.js';
import { TimeEntriesController } from './time-entries.controller.js';
import { TimeEntriesService } from './time-entries.service.js';

@Module({
  imports: [TeamsModule],
  controllers: [TimeEntriesController, TeamEntriesController],
  providers: [TimeEntriesService, TeamEntriesService],
})
export class TimeEntriesModule {}
