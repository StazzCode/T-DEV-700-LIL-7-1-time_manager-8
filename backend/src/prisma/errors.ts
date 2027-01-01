// True when a write failed on the named unique constraint (or index) of the database.
export function violatesUnique(error: unknown, constraint: string): boolean {
  const e = error as { sqlState?: string; constraint?: string };
  return e?.sqlState === '23505' && !!e.constraint?.startsWith(constraint);
}
