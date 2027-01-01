import { api, query } from './client'
import type { UserSummary } from './types'

/** Jours à l'heure ÷ jours travaillés prévus au planning (R-09). */
export interface Punctuality {
  onTime: number
  worked: number
}

export interface ComplianceAlert {
  rule: 'daily_max' | 'weekly_max' | 'daily_rest'
  /** Jour « 2027-01-04 », ou semaine « 2027-W01 » pour `weekly_max`. */
  period: string
  minutes: number
}

export interface DailyTotal {
  date: string
  minutes: number
}

export interface UserReport {
  user: UserSummary
  weeklyHours: number
  from: string
  to: string
  totalMinutes: number
  daily: DailyTotal[]
  /**
   * `complete: false` : semaine en cours, son écart n'est pas encore significatif.
   * `contractGapMinutes` est nul pour une semaine d'avant l'arrivée de la personne.
   */
  weekly: { week: string; minutes: number; contractGapMinutes: number | null; complete: boolean }[]
  punctuality: Punctuality
  alerts: ComplianceAlert[]
  suspiciousCount: number
}

export interface Period {
  /** Jours de Paris, bornes incluses. */
  from: string
  to: string
}

export const getMyReport = ({ from, to }: Period) => api<UserReport>(`/reports/me${query({ from, to })}`)
export const getUserReport = (id: string, { from, to }: Period) =>
  api<UserReport>(`/reports/users/${id}${query({ from, to })}`)

export interface TeamReport {
  team: { id: string; name: string }
  from: string
  to: string
  totalMinutes: number
  /** Nul quand la période ne contient aucun jour ouvré. */
  averageDailyMinutes: number | null
  averageWeeklyMinutes: number
  daily: DailyTotal[]
  punctuality: Punctuality
  alertCount: number
  suspiciousCount: number
  members: {
    user: UserSummary
    weeklyHours: number
    totalMinutes: number
    /** `null` : aucune semaine terminée dans la période. */
    contractGapMinutes: number | null
    punctuality: Punctuality
    alerts: ComplianceAlert[]
    suspiciousCount: number
  }[]
}

export const getTeamReport = (id: string, { from, to }: Period) =>
  api<TeamReport>(`/reports/teams/${id}${query({ from, to })}`)
