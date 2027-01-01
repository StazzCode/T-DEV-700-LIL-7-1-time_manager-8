import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { setUnauthorizedHandler } from '../api/client'
import type { RoleName } from '../api/types'
import { AuthContext, AuthError, type AuthValue, type SessionUser } from './authContext'
import { authClient } from './authClient'

interface RawUser {
  id: string
  name?: string | null
  email: string
  role?: string | null
}

// Le rôle appartient à notre base (colonne `role` de la table User) et arrive dans la session.
// Toute valeur inconnue retombe sur « employee » : c'est le rôle qui a le moins de droits.
function toSessionUser(raw: RawUser): { user: SessionUser; role: RoleName } {
  return {
    user: { id: raw.id, name: raw.name || raw.email, email: raw.email },
    role: raw.role === 'manager' ? 'manager' : 'employee',
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null)
  const [role, setRole] = useState<RoleName>('employee')
  const [status, setStatus] = useState<AuthValue['status']>('loading')

  const [signedOut, setSignedOut] = useState(false)

  const apply = useCallback((raw: RawUser | null) => {
    if (!raw) {
      setUser(null)
      setRole('employee')
      return
    }
    const next = toSessionUser(raw)
    setUser(next.user)
    setRole(next.role)
  }, [])

  // Au chargement : le cookie de session existe peut-être déjà, on demande au backend qui c'est.
  useEffect(() => {
    let ignore = false
    async function restore() {
      try {
        const result = await authClient.getSession()
        if (!ignore) apply(result.data?.user ?? null)
      } catch {
        // backend injoignable : on reste déconnecté, la page de connexion s'affichera
      } finally {
        if (!ignore) setStatus('ready')
      }
    }
    void restore()
    return () => {
      ignore = true
    }
  }, [apply])

  // Le backend répond 401 à une requête : la session a expiré, on repasse en déconnecté.
  useEffect(() => {
    setUnauthorizedHandler(() => apply(null))
    return () => setUnauthorizedHandler(null)
  }, [apply])

  const login = useCallback(
    async (email: string, password: string) => {
      const result = await authClient.signIn.email({ email, password })
      if (result.error || !result.data?.user) {
        throw new AuthError(result.error?.status ?? 0, result.error?.message ?? 'Connexion refusée')
      }
      setSignedOut(false)
      apply(result.data.user)
    },
    [apply],
  )

  const logout = useCallback(async () => {
    // Le cookie n'est effacé que par le serveur : sans sa réponse, recharger la page rouvrirait la session.
    const { error } = await authClient.signOut()
    if (error && error.status !== 401) {
      throw new AuthError(error.status ?? 0, error.message ?? 'Déconnexion refusée')
    }
    setSignedOut(true)
    apply(null)
  }, [apply])

  const changePassword = useCallback(async (currentPassword: string, newPassword: string) => {
    const result = await authClient.changePassword({
      currentPassword,
      newPassword,
      revokeOtherSessions: true,
    })
    if (result.error) {
      throw new AuthError(result.error.status ?? 0, result.error.message ?? 'Changement refusé')
    }
  }, [])

  const value = useMemo<AuthValue>(
    () => ({ user, role, status, signedOut, login, logout, changePassword }),
    [user, role, status, signedOut, login, logout, changePassword],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
