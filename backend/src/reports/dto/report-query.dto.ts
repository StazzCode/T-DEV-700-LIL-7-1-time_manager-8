import { ValidateIf } from 'class-validator';
import { IsDay } from '../../common/validation.js';

// Both days, or neither for the current week.
export class ReportQueryDto {
  @ValidateIf((q: ReportQueryDto) => q.from !== undefined || q.to !== undefined)
  @IsDay()
  from?: string;

  @ValidateIf((q: ReportQueryDto) => q.from !== undefined || q.to !== undefined)
  @IsDay()
  to?: string;
}
