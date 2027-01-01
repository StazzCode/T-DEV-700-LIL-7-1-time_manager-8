import { Suspense, useRef, useState } from 'react'
import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'
import { useFocusOnNavigation } from '../lib/useFocusOnNavigation'
import { useMediaQuery } from '../lib/useMediaQuery'
import { ApiStatus } from './ApiStatus'

const EMPLOYEE_LINKS = [
  { to: '/', label: 'Tableau de bord' },
  { to: '/history', label: 'Historique' },
  { to: '/corrections', label: 'Mes demandes' },
]

const MANAGER_LINKS = [
  { to: '/teams', label: 'Équipes' },
  { to: '/team-entries', label: 'Pointages' },
  { to: '/review', label: 'À valider' },
  { to: '/users', label: 'Utilisateurs' },
]

export function Layout() {
  const { user, role, logout } = useAuth()
  const navigate = useNavigate()
  const menu = useRef<HTMLDivElement>(null)
  // Même seuil que dans app.css : en dessous, les liens passent dans un menu.
  const wide = useMediaQuery('(min-width: 56rem)', true)
  const [logoutFailed, setLogoutFailed] = useState(false)
  useFocusOnNavigation()

  // À chaque clic dans le menu, même sur le lien de la page déjà ouverte.
  function closeMenu() {
    if (!wide) menu.current?.hidePopover()
  }

  async function onLogout() {
    closeMenu()
    setLogoutFailed(false)
    try {
      await logout()
      navigate('/login')
    } catch {
      setLogoutFailed(true)
    }
  }

  const links = role === 'manager' ? [...EMPLOYEE_LINKS, ...MANAGER_LINKS] : EMPLOYEE_LINKS
  const account = user && (
    <>
      <NavLink to="/account" className="user" aria-label={`Mon compte, ${user.name}`} onClick={closeMenu}>
        {user.name}
      </NavLink>
      <button type="button" className="btn btn--secondary" onClick={onLogout}>
        Se déconnecter
      </button>
    </>
  )

  return (
    <>
      <a className="skip-link" href="#main">
        Aller au contenu
      </a>
      <header className="app-header" data-role={role ?? undefined}>
        <span className="brand">Time Manager</span>
        {user && (
          <>
            <nav aria-label="Navigation principale">
              {!wide && (
                <button type="button" className="btn btn--secondary" popoverTarget="menu">
                  Menu
                </button>
              )}
              <div id="menu" ref={menu} popover={wide ? undefined : 'auto'}>
                <ul>
                  {links.map(({ to, label }) => (
                    <li key={to}>
                      <NavLink to={to} end={to === '/'} onClick={closeMenu}>
                        {label}
                      </NavLink>
                    </li>
                  ))}
                </ul>
                {!wide && <div className="menu-account">{account}</div>}
              </div>
            </nav>
            {wide && account}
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
