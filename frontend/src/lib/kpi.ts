import type { ComplianceAlert, Punctuality } from '../api/reports'
import { formatMinutes } from './duration'
import { formatFullDay } from './paris'

/** « 80 % », ou « — » sans jour travaillé. */
export function punctualityRate({ onTime, worked }: Punctuality): string {
  return worked === 0 ? '—' : `${Math.round((onTime / worked) * 100)} %`
}

/** Phrase d'alerte du Code du travail, lisible par un employé. */
export function alertText({ rule, period, minutes }: ComplianceAlert): string {
  if (rule === 'weekly_max') {
    return `Semaine ${Number(period.slice(-2))} : ${formatMinutes(minutes)} travaillées, le maximum est 48 h.`
  }
  const day = formatFullDay(period)
  return rule === 'daily_max'
    ? `${day} : ${formatMinutes(minutes)} travaillées, le maximum est 10 h.`
    : `${day} : ${formatMinutes(minutes)} de repos avant la reprise, le minimum est 11 h.`
}
