import { useAuth } from '../auth/useAuth'
import { usePageTitle } from '../lib/usePageTitle'

// Page provisoire : le bouton de pointage et les totaux arrivent avec US-10 à US-13 (S2).
export function DashboardPage() {
  usePageTitle('Tableau de bord')
  const { user, role } = useAuth()

  return (
    <div className="stack">
      <h1>Tableau de bord</h1>
      <p>Bonjour {user?.name}.</p>
      <ul>
        <li>Email : {user?.email}</li>
        <li>Rôle : {role === 'manager' ? 'manager' : 'employé'}</li>
      </ul>
    </div>
  )
}
