import { Transform } from 'class-transformer';
import { ValidateIf } from 'class-validator';

// The field may be left out, but not sent as null (unlike @IsOptional, which lets null through).
export const IfDefined = () =>
  ValidateIf((_, value: unknown) => value !== undefined);

export const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  );
