import { api, query } from './client'
import type { Page, RoleName, UserSummary } from './types'

/** Fiche complète, telle que la voit un manager. */
export interface User extends UserSummary {
  phone: string | null
  weeklyHours: number
  createdAt: string
}

export interface UserInput {
  firstName: string
  lastName: string
  phone?: string
  role: RoleName
  weeklyHours: number
}

/** Le mot de passe provisoire n'est renvoyé qu'une fois : il faut l'afficher tout de suite. */
export interface TemporaryPassword {
  temporaryPassword: string
}

export const listUsers = (params: { q?: string; page?: number; pageSize?: number } = {}) =>
  api<Page<User>>(`/users${query(params)}`)
export const getUser = (id: string) => api<User>(`/users/${id}`)
export const createUser = (body: UserInput & { email: string }) =>
  api<User & TemporaryPassword>('/users', { method: 'POST', body })
export const updateUser = (id: string, body: UserInput) => api<User>(`/users/${id}`, { method: 'PATCH', body })
export const deleteUser = (id: string) => api<unknown>(`/users/${id}`, { method: 'DELETE' })
export const resetPassword = (id: string) =>
  api<TemporaryPassword>(`/users/${id}/reset-password`, { method: 'POST' })
