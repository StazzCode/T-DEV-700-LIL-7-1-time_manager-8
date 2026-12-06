import { api } from './client'

// Formes renvoyées par le backend (backend/src/time-entries/time-entries.service.ts, branche feat/time-entries).
// Provisoire : à remplacer par les types générés une fois le contrat exposé.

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

export interface HistoryPage {
  data: TimeEntry[]
  meta: { page: number; pageSize: number; total: number }
}

export const clockIn = () => api<TimeEntry>('/time-entries/clock-in', { method: 'POST' })
export const clockOut = () => api<TimeEntry>('/time-entries/clock-out', { method: 'POST' })
export const getCurrent = () => api<CurrentState>('/time-entries/current')
export const getHistory = (page: number, pageSize = 20) =>
  api<HistoryPage>(`/me/time-entries?page=${page}&pageSize=${pageSize}`)
