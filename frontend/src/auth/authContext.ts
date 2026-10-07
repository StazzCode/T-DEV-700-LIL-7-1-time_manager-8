import { createContext } from 'react'
import type { RoleName } from '../api/types'

export interface SessionUser {
  id: string
  name: string
  email: string
}

/** Échec de connexion. `status` vient de Neon Auth (0 : pas de réponse, service injoignable). */
export class AuthError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export interface AuthValue {
  user: SessionUser | null
  /** Rôle applicatif, lu côté backend. « employee » tant que le backend ne le dit pas. */
  role: RoleName
  /** « loading » tant qu'on ne sait pas si une session existe déjà. */
  status: 'loading' | 'ready'
  /** Faux quand VITE_NEON_AUTH_URL est absente : la connexion est alors impossible. */
  configured: boolean
  login: (email: string, password: string) => Promise<void>
  logout: () => Promise<void>
}

export const AuthContext = createContext<AuthValue | null>(null)
