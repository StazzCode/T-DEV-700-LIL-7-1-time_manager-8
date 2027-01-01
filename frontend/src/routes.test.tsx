import { render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { RoleName } from './api/types'
import { AuthContext } from './auth/authContext'
import { routes } from './routes'
import { expectAccessible } from './test/axe'
import { mockApi, pageOf, person } from './test/mockApi'

function AppRoutes() {
  return useRoutes(routes)
}

function open(path: string, role: RoleName) {
  render(
    <AuthContext.Provider
      value={{
        user: { id: 'u1', name: 'Karim Benali', email: 'karim@example.com' },
        role,
        status: 'ready',
        login: vi.fn(),
        logout: vi.fn(),
        changePassword: vi.fn(),
      }}
    >
      <MemoryRouter initialEntries={[path]}>
        <AppRoutes />
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

const lea = person('Léa', 'Moreau')
const karim = { ...person('Karim', 'Benali', 'manager'), id: 'u1' }
const DAY = '2026-12-14'
const punctuality = { onTime: 1, worked: 2 }
const alerts = [{ rule: 'daily_max', period: DAY, minutes: 630 }]
const entry = {
  id: 'e1',
  clockIn: '2026-12-14T08:00:00Z',
  clockOut: '2026-12-14T21:00:00Z',
  source: 'web',
  durationMinutes: 780,
  suspicious: true,
  verified: false,
  user: lea,
}
const correction = {
  id: 'c1',
  timeEntryId: 'e1',
  requester: lea,
  currentClockIn: entry.clockIn,
  currentClockOut: entry.clockOut,
  requestedClockIn: entry.clockIn,
  requestedClockOut: '2026-12-14T16:30:00Z',
  reason: 'Sortie oubliée',
  status: 'pending',
  reviewer: null,
  reviewComment: null,
  reviewedAt: null,
  createdAt: '2026-12-15T08:00:00Z',
}
const team = {
  id: 't1',
  name: 'Opérations',
  description: 'Logistique',
  manager: karim,
  memberCount: 1,
  members: [lea],
  createdAt: '2026-12-01T08:00:00Z',
}
const userReport = {
  user: lea,
  weeklyHours: 35,
  from: DAY,
  to: '2026-12-20',
  totalMinutes: 630,
  daily: [{ date: DAY, minutes: 630 }],
  weekly: [{ week: '2026-W51', minutes: 630, contractGapMinutes: -1470, complete: true }],
  punctuality,
  alerts,
  suspiciousCount: 1,
}
const teamReport = {
  team: { id: 't1', name: 'Opérations' },
  from: DAY,
  to: '2026-12-20',
  totalMinutes: 630,
  averageDailyMinutes: 126,
  averageWeeklyMinutes: 630,
  daily: userReport.daily,
  punctuality,
  alertCount: 1,
  suspiciousCount: 1,
  members: [
    { user: lea, weeklyHours: 35, totalMinutes: 630, contractGapMinutes: -1470, punctuality, alerts, suspiciousCount: 1 },
  ],
}

beforeEach(() => {
  mockApi({
    'GET ': 'Hello World!',
    'GET /time-entries/current': { openEntry: null, todayMinutes: 450, weekMinutes: 1260 },
    'GET /me/time-entries': pageOf([entry]),
    'GET /time-entries': pageOf([entry]),
    'GET /corrections': pageOf([correction]),
    'GET /reports/me': userReport,
    'GET /reports/users/u2': userReport,
    'GET /reports/teams/t1': teamReport,
    'GET /teams': pageOf([team], 21),
    'GET /teams/t1': team,
    'GET /users': pageOf([{ ...lea, phone: null, weeklyHours: 35, createdAt: '2026-12-01T08:00:00Z' }]),
    'GET /users/u2': lea,
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

// Chaque adresse s'ouvre, a son titre, et passe les règles axe-core. Les pages manager sont chargées à la demande.
describe('adresses de l’application', () => {
  it.each([
    ['/', 'Tableau de bord', '−24 h 30'],
    ['/history', 'Historique', '13 h 00'],
    ['/corrections', 'Mes demandes', 'Sortie oubliée'],
    ['/account', 'Mon compte', 'karim@example.com'],
    ['/teams', 'Équipes', '1 membre · dirigée par Karim Benali'],
    ['/teams/t1', 'Opérations', '−24 h 30'],
    ['/members/u2', 'Léa Moreau', '13 h 00'],
    ['/team-entries', 'Pointages', '13 h 00'],
    ['/review', 'Demandes de correction', 'Sortie oubliée'],
    ['/users', 'Utilisateurs', 'léa@example.com'],
    ['/adresse-inconnue', 'Page introuvable', 'Retour à l\'accueil'],
  ])('%s affiche « %s » et ses données à un manager', async (path, title, content) => {
    open(path, 'manager')
    expect(await screen.findByRole('heading', { level: 1, name: new RegExp(title) })).toBeInTheDocument()
    expect((await screen.findAllByText(content)).length).toBeGreaterThan(0)
    // Axe ne dirait rien d'utile d'une page encore en chargement ou en erreur.
    await waitFor(() => expect(screen.queryByText(/^Chargement/)).not.toBeInTheDocument())
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await expectAccessible()
  })

  it.each(['/teams', '/teams/t1', '/members/u2', '/team-entries', '/review', '/users'])(
    '%s est refusée à un employé',
    async (path) => {
      open(path, 'employee')
      expect(await screen.findByRole('heading', { name: 'Accès refusé' })).toBeInTheDocument()
    },
  )
})
