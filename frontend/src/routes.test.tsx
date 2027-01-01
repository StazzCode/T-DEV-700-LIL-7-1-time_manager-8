import { render, screen } from '@testing-library/react'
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

const team = { id: 't1', name: 'Opérations', manager: person('Claire', 'Martin', 'manager'), members: [], memberCount: 0 }

beforeEach(() => {
  mockApi({
    'GET /me/time-entries': pageOf([]),
    'GET /time-entries': pageOf([]),
    'GET /corrections': pageOf([]),
    'GET /teams': pageOf([]),
    'GET /teams/t1': team,
    'GET /users': pageOf([]),
    'GET /users/u2': person('Léa', 'Moreau'),
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

// Chaque adresse s'ouvre, a son titre, et passe les règles axe-core. Les pages manager sont chargées à la demande.
describe('adresses de l’application', () => {
  it.each([
    ['/', 'Tableau de bord'],
    ['/history', 'Historique'],
    ['/corrections', 'Mes demandes'],
    ['/account', 'Mon compte'],
    ['/teams', 'Équipes'],
    ['/teams/t1', 'Opérations'],
    ['/members/u2', 'Léa Moreau'],
    ['/team-entries', 'Pointages'],
    ['/review', 'Demandes de correction'],
    ['/users', 'Utilisateurs'],
    ['/adresse-inconnue', 'Page introuvable'],
  ])('%s affiche « %s » à un manager', async (path, title) => {
    open(path, 'manager')
    expect(await screen.findByRole('heading', { level: 1, name: new RegExp(title) })).toBeInTheDocument()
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
