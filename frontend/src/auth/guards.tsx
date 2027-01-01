import { Navigate, Outlet, useLocation } from 'react-router-dom'
import type { RoleName } from '../api/types'
import { ForbiddenPage } from '../pages/ForbiddenPage'
import { useAuth } from './useAuth'

// Ces gardes ne servent qu'au confort : le backend revérifie chaque requête.

export function RequireAuth() {
  const { user, status, signedOut } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <output>Chargement…</output>
  if (!user) return <Navigate to="/login" replace state={signedOut ? null : { from: location.pathname }} />
  return <Outlet />
}

export function RequireRole({ allow }: { allow: RoleName }) {
  const { role } = useAuth()
  if (role !== allow) return <ForbiddenPage />
  return <Outlet />
}
