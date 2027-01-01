import type { Orm } from '../prisma/prisma.service.js';

type UserRow = NonNullable<Awaited<ReturnType<Orm['User']['first']>>>;
type SummaryRow = Pick<
  UserRow,
  'id' | 'email' | 'firstName' | 'lastName' | 'role'
>;

// What anyone sharing a team may see.
export const toSummary = ({
  id,
  email,
  firstName,
  lastName,
  role,
}: SummaryRow) => ({ id, email, firstName, lastName, role });

// What managers and the person themselves may see.
export const toUser = (row: UserRow) => ({
  ...toSummary(row),
  phone: row.phone,
  weeklyHours: row.weeklyHours,
  createdAt: new Date(row.createdAt).toISOString(),
});
