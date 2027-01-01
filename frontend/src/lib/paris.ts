// Jours et heures de l'entreprise. Le serveur compte en jours de Paris (R-04) : l'interface fait pareil,
// même si le navigateur est réglé sur un autre fuseau.

export const TIME_ZONE = 'Europe/Paris'
const DAY_MS = 24 * 3600_000

// Le suédois écrit les dates « 2027-01-04 08:30 », presque au format ISO.
const WALL = new Intl.DateTimeFormat('sv-SE', { timeZone: TIME_ZONE, dateStyle: 'short', timeStyle: 'short' })

/** Jour de Paris d'un instant → « 2027-01-04 ». */
export function parisDay(instant: Date | number | string): string {
  return WALL.format(new Date(instant)).slice(0, 10)
}

/** Instant ISO → valeur d'un champ `datetime-local`, à l'heure de Paris. */
export function toLocalInput(iso: string): string {
  return WALL.format(new Date(iso)).replace(' ', 'T')
}

/** Valeur d'un champ `datetime-local` (heure de Paris) → instant ISO en UTC. */
export function fromLocalInput(value: string): string {
  const wall = Date.parse(`${value}:00Z`)
  const offset = (t: number) => Date.parse(`${toLocalInput(new Date(t).toISOString())}:00Z`) - t
  // Deux passes : le décalage lu autour d'un changement d'heure peut être celui d'avant.
  return new Date(wall - offset(wall - offset(wall))).toISOString()
}

export function addDays(day: string, count: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + count * DAY_MS).toISOString().slice(0, 10)
}

/** Lundi de la semaine ISO de ce jour. */
export function weekStart(day: string): string {
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay() || 7
  return addDays(day, 1 - weekday)
}

const dayFormat = (options: Intl.DateTimeFormatOptions) => {
  const format = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...options })
  return (day: string) => format.format(new Date(`${day}T00:00:00Z`))
}

/** « 2027-01-04 » → « 4 janvier ». */
export const formatDayMonth = dayFormat({ day: 'numeric', month: 'long' })
/** « 2027-01-04 » → « lundi 4 janvier ». */
export const formatFullDay = dayFormat({ weekday: 'long', day: 'numeric', month: 'long' })
/** « 2027-01-04 » → « lun. 4 ». */
export const formatShortDay = dayFormat({ weekday: 'short', day: 'numeric' })
