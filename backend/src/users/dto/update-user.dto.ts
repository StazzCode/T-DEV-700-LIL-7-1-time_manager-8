import {
  IsIn,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { IfDefined, Trim } from '../../common/validation.js';

export class UpdateUserDto {
  @IfDefined()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName?: string;

  @IfDefined()
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName?: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(30)
  phone?: string | null;

  @IfDefined()
  @IsIn(['employee', 'manager'])
  role?: 'employee' | 'manager';

  @IfDefined()
  @IsNumber()
  @Min(0)
  @Max(48)
  weeklyHours?: number;
}
