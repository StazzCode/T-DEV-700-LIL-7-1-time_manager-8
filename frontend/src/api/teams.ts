import { api, query } from './client'
import type { Page, UserSummary } from './types'

export interface Team {
  id: string
  name: string
  description: string | null
  manager: UserSummary
  memberCount: number
  createdAt: string
}

export interface TeamDetail extends Team {
  members: (UserSummary & { joinedAt: string })[]
}

export interface TeamInput {
  name: string
  description: string
}

export const listTeams = (params: { page?: number; pageSize?: number } = {}) =>
  api<Page<Team>>(`/teams${query(params)}`)
export const getTeam = (id: string) => api<TeamDetail>(`/teams/${id}`)
export const createTeam = (body: TeamInput) => api<TeamDetail>('/teams', { method: 'POST', body })
export const updateTeam = (id: string, body: TeamInput) => api<TeamDetail>(`/teams/${id}`, { method: 'PATCH', body })
export const deleteTeam = (id: string) => api(`/teams/${id}`, { method: 'DELETE' })
export const addMember = (id: string, userId: string) =>
  api<TeamDetail>(`/teams/${id}/members`, { method: 'POST', body: { userId } })
export const removeMember = (id: string, userId: string) =>
  api(`/teams/${id}/members/${userId}`, { method: 'DELETE' })
