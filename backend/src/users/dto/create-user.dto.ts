import { IsEmail, IsIn, IsNotEmpty, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export class CreateUserDto {
  @IsEmail()
  email!: string;

  @IsString()
  @IsNotEmpty()
  firstName!: string;

  @IsString()
  @IsNotEmpty()
  lastName!: string;

  @IsOptional()
  @IsString()
  phone?: string;

  @IsOptional()
  @IsIn(['employee', 'manager'])
  role?: 'employee' | 'manager';

  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(48)
  weeklyHours?: number;
}
