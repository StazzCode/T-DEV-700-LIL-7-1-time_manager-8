import type { RoleName, UserSummary } from '../api/types'

export const fullName = ({ firstName, lastName }: Pick<UserSummary, 'firstName' | 'lastName'>) =>
  `${firstName} ${lastName}`

export const ROLE_LABELS: Record<RoleName, string> = { employee: 'Employé', manager: 'Manager' }
