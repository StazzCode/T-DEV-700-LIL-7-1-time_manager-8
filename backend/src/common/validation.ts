import { Transform } from 'class-transformer';
import {
  isISO8601,
  ValidateBy,
  ValidateIf,
  type ValidationOptions,
} from 'class-validator';

// The field may be left out, but not sent as null (unlike @IsOptional, which lets null through).
export const IfDefined = () =>
  ValidateIf((_, value: unknown) => value !== undefined);

// Also drops NUL characters, which PostgreSQL refuses in a text.
export const Trim = () =>
  Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.replaceAll('\0', '').trim() : value,
  );

// A calendar day that exists, as YYYY-MM-DD. Years from 1000 to 2999, so that
// computing with its neighbours always gives a valid date.
export const IsDay = (options?: ValidationOptions) =>
  ValidateBy(
    {
      name: 'isDay',
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' &&
          /^[12]\d{3}-\d{2}-\d{2}$/.test(value) &&
          isISO8601(value, { strict: true }),
        defaultMessage: () => '$property must be a day as YYYY-MM-DD',
      },
    },
    options,
  );

// A date and time with its offset: without one, its meaning would depend on the server.
export const IsInstant = (options?: ValidationOptions) =>
  ValidateBy(
    {
      name: 'isInstant',
      validator: {
        validate: (value: unknown) =>
          typeof value === 'string' &&
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,6})?)?(Z|[+-]\d{2}:\d{2})$/.test(
            value,
          ) &&
          isISO8601(value, { strict: true }) &&
          !Number.isNaN(Date.parse(value)),
        defaultMessage: () =>
          '$property must be an ISO 8601 date and time with an offset',
      },
    },
    options,
  );
