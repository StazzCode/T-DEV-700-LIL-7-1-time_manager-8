import { IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';
import { IsInstant, Trim } from '../../common/validation.js';

export class UpdateEntryDto {
  @IsInstant()
  clockIn!: string;

  @IsInstant()
  clockOut!: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}

export class CreateEntryDto extends UpdateEntryDto {
  @IsUUID()
  userId!: string;
}
