import { useState } from 'react'
import { useAuth } from '../auth/useAuth'
import { TimeClock } from '../components/TimeClock'
import { WeekReport } from '../components/WeekReport'
import { usePageTitle } from '../lib/usePageTitle'

export function DashboardPage() {
  usePageTitle('Tableau de bord')
  const { user } = useAuth()
  const [punches, setPunches] = useState(0)

  return (
    <div className="stack">
      <div>
        <h1>Tableau de bord</h1>
        <p className="lead">Bonjour {user?.name}.</p>
      </div>
      <TimeClock onPunch={() => setPunches((n) => n + 1)} />
      <WeekReport refreshKey={punches} />
    </div>
  )
}
