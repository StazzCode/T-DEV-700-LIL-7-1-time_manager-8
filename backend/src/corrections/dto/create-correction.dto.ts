import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { IsInstant, Trim } from '../../common/validation.js';

export class CreateCorrectionDto {
  // Left out when the whole session was forgotten.
  @IsOptional()
  @IsUUID()
  timeEntryId?: string | null;

  @IsInstant()
  requestedClockIn!: string;

  @IsInstant()
  requestedClockOut!: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(500)
  reason!: string;
}
