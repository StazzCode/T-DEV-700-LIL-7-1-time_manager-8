import { Module } from '@nestjs/common';
import { TeamsModule } from '../teams/teams.module.js';
import { ReportsController } from './reports.controller.js';
import { ReportsService } from './reports.service.js';

@Module({
  imports: [TeamsModule],
  controllers: [ReportsController],
  providers: [ReportsService],
})
export class ReportsModule {}
