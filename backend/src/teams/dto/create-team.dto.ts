import {
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { IfDefined, Trim } from '../../common/validation.js';

export class CreateTeamDto {
  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @Trim()
  @IsString()
  @MaxLength(500)
  description?: string | null;

  // Defaults to the author of the request.
  @IfDefined()
  @IsUUID()
  managerId?: string;
}
