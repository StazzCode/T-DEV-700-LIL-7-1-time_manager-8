import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { api, setUnauthorizedHandler } from '../api/client'
import type { Me, RoleName } from '../api/types'
import { AuthContext, AuthError, type AuthValue, type SessionUser } from './authContext'
import { authClient } from './authClient'
import { clearToken } from './token'

// Neon Auth ne sait pas si quelqu'un est employé ou manager : ce rôle appartient à notre base.
// `GET /me` n'existe pas encore côté backend ; en attendant, tout le monde est « employee »
// (le moins de droits). Le jour où la route répond, rien d'autre ne change ici.
async function loadRole(): Promise<RoleName> {
  try {
    const me = await api<Me>('/me')
    return me.role === 'manager' ? 'manager' : 'employee'
  } catch {
    return 'employee'
  }
}

interface RawUser {
  id: string
  name?: string | null
  email: string
}

function toSessionUser(raw: RawUser): SessionUser {
  return { id: raw.id, name: raw.name || raw.email, email: raw.email }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [role, setRole] = useState<RoleName>('employee')
  const [status, setStatus] = useState<AuthValue['status']>('loading')

  // Au chargement : Neon Auth garde la session dans un cookie, on la relit.
  useEffect(() => {
    let ignore = false
    async function restore() {
      try {
        const result = await authClient?.getSession()
        const sessionUser = result?.data?.user
        if (sessionUser && !ignore) {
          const nextRole = await loadRole()
          if (!ignore) {
            setUser(toSessionUser(sessionUser))
            setRole(nextRole)
          }
        }
      } catch {
        // pas de session à restaurer : on reste déconnecté
      } finally {
        if (!ignore) setStatus('ready')
      }
    }
    void restore()
    return () => {
      ignore = true
    }
  }, [])

  // Le backend refuse même un token tout neuf : la session n'est plus valable.
  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearToken()
      setUser(null)
    })
    return () => setUnauthorizedHandler(null)
  }, [])

  const login = useCallback(async (email: string, password: string) => {
    if (!authClient) throw new AuthError(0, 'not_configured')
    const result = await authClient.signIn.email({ email, password })
    if (result.error || !result.data?.user) {
      throw new AuthError(result.error?.status ?? 0, result.error?.message ?? 'Connexion refusée')
    }
    clearToken()
    const nextRole = await loadRole()
    setUser(toSessionUser(result.data.user))
    setRole(nextRole)
  }, [])

  const logout = useCallback(async () => {
    await authClient?.signOut().catch(() => undefined)
    clearToken()
    setUser(null)
    setRole('employee')
  }, [])

  const value = useMemo<AuthValue>(
    () => ({ user, role, status, configured: authClient !== null, login, logout }),
    [user, role, status, login, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
