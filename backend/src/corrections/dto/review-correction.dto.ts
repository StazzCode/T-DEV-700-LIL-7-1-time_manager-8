import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { Trim } from '../../common/validation.js';

export class ReviewCorrectionDto {
  @IsIn(['approved', 'rejected'])
  status!: 'approved' | 'rejected';

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(500)
  reviewComment?: string | null;
}
