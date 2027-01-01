import { Module } from '@nestjs/common';
import { TeamScopeService } from './team-scope.service.js';
import { TeamsController } from './teams.controller.js';
import { TeamsService } from './teams.service.js';

@Module({
  controllers: [TeamsController],
  providers: [TeamsService, TeamScopeService],
  exports: [TeamScopeService],
})
export class TeamsModule {}
