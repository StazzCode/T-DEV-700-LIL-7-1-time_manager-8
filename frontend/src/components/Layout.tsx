import { Suspense, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { ApiStatus } from './ApiStatus'

export function Layout() {
  const { user, role, logout } = useAuth()
  const navigate = useNavigate()
  const [logoutFailed, setLogoutFailed] = useState(false)

  async function onLogout() {
    setLogoutFailed(false)
    try {
      await logout()
      navigate('/login')
    } catch {
      setLogoutFailed(true)
    }
  }

  return (
    <>
      <a className="skip-link" href="#main">
        Aller au contenu
      </a>
      <header className="app-header">
        <span className="brand">Time Manager</span>
        {user && (
          <>
            <nav aria-label="Navigation principale">
              <NavLink to="/" end>
                Tableau de bord
              </NavLink>
              <NavLink to="/history">Historique</NavLink>
              <NavLink to="/corrections">Mes demandes</NavLink>
              {role === 'manager' && (
                <>
                  <NavLink to="/teams">Équipes</NavLink>
                  <NavLink to="/team-entries">Pointages</NavLink>
                  <NavLink to="/review">À valider</NavLink>
                  <NavLink to="/users">Utilisateurs</NavLink>
                </>
              )}
            </nav>
            <NavLink to="/account" className="user" aria-label={`Mon compte, ${user.name}`}>
              {user.name}
            </NavLink>
            <button type="button" className="btn btn--secondary" onClick={onLogout}>
              Se déconnecter
            </button>
          </>
        )}
      </header>
      <main id="main" tabIndex={-1} className="app-main">
        {logoutFailed && user && (
          <p role="alert" className="alert">
            Déconnexion impossible : votre session est toujours ouverte. Réessayez.
          </p>
        )}
        <Suspense fallback={<output>Chargement…</output>}>
          <Outlet />
        </Suspense>
      </main>
      <footer className="app-footer">
        <ApiStatus />
      </footer>
    </>
  )
}
