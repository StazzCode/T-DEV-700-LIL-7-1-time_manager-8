import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../common/pagination-query.dto.js';

export class ListCorrectionsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(['mine', 'team'])
  scope: 'mine' | 'team' = 'mine';

  @IsOptional()
  @IsIn(['pending', 'approved', 'rejected'])
  status?: 'pending' | 'approved' | 'rejected';
}
