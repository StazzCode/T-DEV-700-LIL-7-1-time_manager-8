import { lazy } from 'react'

// Écrans manager : chargés à la demande, un employé ne les télécharge jamais.
export const MemberPage = lazy(() => import('./MemberPage').then((m) => ({ default: m.MemberPage })))
export const ReviewPage = lazy(() => import('./ReviewPage').then((m) => ({ default: m.ReviewPage })))
export const TeamEntriesPage = lazy(() => import('./TeamEntriesPage').then((m) => ({ default: m.TeamEntriesPage })))
export const TeamPage = lazy(() => import('./TeamPage').then((m) => ({ default: m.TeamPage })))
export const TeamsPage = lazy(() => import('./TeamsPage').then((m) => ({ default: m.TeamsPage })))
export const UsersPage = lazy(() => import('./UsersPage').then((m) => ({ default: m.UsersPage })))
