import { api, query } from './client'
import type { Page, UserSummary } from './types'

export type CorrectionStatus = 'pending' | 'approved' | 'rejected'

export interface Correction {
  id: string
  /** `null` : pointage entièrement oublié. */
  timeEntryId: string | null
  requester: UserSummary
  currentClockIn: string | null
  currentClockOut: string | null
  /** Départ du pointage au moment de la lecture : il diffère si la personne a pointé depuis sa demande. */
  entryClockOut: string | null
  requestedClockIn: string
  requestedClockOut: string
  reason: string
  status: CorrectionStatus
  reviewer: UserSummary | null
  reviewComment: string | null
  reviewedAt: string | null
  createdAt: string
}

export interface CorrectionInput {
  timeEntryId?: string
  requestedClockIn: string
  requestedClockOut: string
  reason: string
}

interface ListOptions {
  scope?: 'mine' | 'team'
  status?: CorrectionStatus
  page?: number
  pageSize?: number
}

export const listCorrections = (options: ListOptions = {}) =>
  api<Page<Correction>>(`/corrections${query({ ...options })}`)
export const requestCorrection = (body: CorrectionInput) =>
  api<Correction>('/corrections', { method: 'POST', body })
export const reviewCorrection = (id: string, body: { status: 'approved' | 'rejected'; reviewComment?: string }) =>
  api<Correction>(`/corrections/${id}`, { method: 'PATCH', body })
