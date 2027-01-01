import { BadRequestException } from '@nestjs/common';
import { addDays, COMPANY_TZ, dayStart } from '../reports/calc/time-calc.js';

// Days in Paris, both included, to the instants [since, until).
export function toInstants(from?: string, to?: string) {
  if (from && to && from > to) {
    throw new BadRequestException('« from » doit précéder « to ».');
  }
  return {
    since: from && dayStart(from, COMPANY_TZ).toISOString(),
    until: to && dayStart(addDays(to, 1), COMPANY_TZ).toISOString(),
  };
}
