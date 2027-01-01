import { createContext } from 'react'
import type { RoleName } from '../api/types'

export interface SessionUser {
  id: string
  name: string
  email: string
}

/** Échec de connexion. `status` vient de Better Auth (0 : pas de réponse, service injoignable). */
export class AuthError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export interface AuthValue {
  user: SessionUser | null
  /** Rôle applicatif, lu dans la session. « employee » par défaut (le moins de droits). */
  role: RoleName
  /** « loading » tant qu'on ne sait pas si une session existe déjà. */
  status: 'loading' | 'ready'
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
  /** Change le mot de passe et ferme les autres sessions. */
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>
}

export const AuthContext = createContext<AuthValue | null>(null)
