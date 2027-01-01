import { Transform } from 'class-transformer';
import {
  IsEmail,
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

export class CreateUserDto {
  // Better Auth looks emails up in lower case.
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  email!: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  firstName!: string;

  @Trim()
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  lastName!: string;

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
