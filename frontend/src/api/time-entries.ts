import { api } from './client'
import type { Page } from './types'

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
