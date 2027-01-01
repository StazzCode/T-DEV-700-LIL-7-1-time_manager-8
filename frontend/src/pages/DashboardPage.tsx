import { useAuth } from '../auth/useAuth'
import { RecentEvent } from '../components/RecentEvent'
import { TimeClock } from '../components/TimeClock'
import { usePageTitle } from '../lib/usePageTitle'

// Page provisoire : le pointage est en place ; les totaux détaillés arrivent avec US-10 à US-13 (S2).
export function DashboardPage() {
  usePageTitle('Tableau de bord')
  const { user, role } = useAuth()

  return (
    <div className="stack">
      <h1>Tableau de bord</h1>
      <TimeClock />
      <p>Bonjour {user?.name}.</p>
      <ul>
        <li>Email : {user?.email}</li>
        <li>Rôle : {role === 'manager' ? 'manager' : 'employé'}</li>
      </ul>
      <RecentEvent title="Connexion réussie" description="Vous êtes bien connecté à votre espace." />
    </div>
  )
}
