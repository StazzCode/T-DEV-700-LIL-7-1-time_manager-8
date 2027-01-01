import { api, query } from './client'
import type { Page, UserSummary } from './types'

export interface TimeEntry {
  id: string
  /** ISO 8601, UTC. */
  clockIn: string
  clockOut: string | null
  source: string
  durationMinutes: number | null
  /** Vrai si la session paraît anormale (trop longue, ou restée ouverte). */
  suspicious: boolean
}

export interface CurrentState {
  openEntry: TimeEntry | null
  todayMinutes: number
  weekMinutes: number
}

export type HistoryPage = Page<TimeEntry>

export const clockIn = () => api<TimeEntry>('/time-entries/clock-in', { method: 'POST' })
export const clockOut = () => api<TimeEntry>('/time-entries/clock-out', { method: 'POST' })
export const getCurrent = () => api<CurrentState>('/time-entries/current')
export const getHistory = (page: number, pageSize = 20) =>
  api<HistoryPage>(`/me/time-entries?page=${page}&pageSize=${pageSize}`)

// ---------- Pointages d'équipe (manager) ----------

export interface TeamEntry extends TimeEntry {
  /** Session de plus de 12 h confirmée par un manager (R-07). */
  verified: boolean
  user: UserSummary
}

export interface EntryFilters {
  userId?: string
  teamId?: string
  from?: string
  to?: string
  page?: number
  pageSize?: number
}

/** Saisie ou correction directe : le motif est inscrit au journal d'audit. */
export interface EntryInput {
  clockIn: string
  clockOut: string
  reason: string
}

export const listTeamEntries = (filters: EntryFilters) =>
  api<Page<TeamEntry>>(`/time-entries${query({ ...filters })}`)
export const createEntry = (userId: string, body: EntryInput) =>
  api<TeamEntry>('/time-entries', { method: 'POST', body: { userId, ...body } })
export const updateEntry = (id: string, body: EntryInput) =>
  api<TeamEntry>(`/time-entries/${id}`, { method: 'PATCH', body })
export const verifyEntry = (id: string) => api<TeamEntry>(`/time-entries/${id}/verify`, { method: 'PATCH' })
