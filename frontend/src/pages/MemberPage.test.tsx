import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { UserReport } from '../api/reports'
import type { TeamEntry } from '../api/time-entries'
import { expectAccessible } from '../test/axe'
import { mockApi, pageOf, person, Refusal } from '../test/mockApi'
import { renderAsManager } from '../test/renderPage'
import { MemberPage } from './MemberPage'

const lea = person('Léa', 'Moreau')
const entry: TeamEntry = {
  id: 'e1',
  clockIn: '2026-12-14T08:00:00Z',
  clockOut: '2026-12-14T16:00:00Z',
  source: 'web',
  durationMinutes: 480,
  suspicious: false,
  verified: false,
  user: lea,
}
const report: UserReport = {
  user: lea,
  weeklyHours: 35,
  from: '2026-12-14',
  to: '2026-12-20',
  totalMinutes: 480,
  daily: [{ date: '2026-12-14', minutes: 480 }],
  weekly: [],
  punctuality: { onTime: 1, worked: 1 },
  alerts: [],
  suspiciousCount: 0,
}
const show = () => renderAsManager(<MemberPage />, { path: '/members/:id', url: '/members/u1' })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('MemberPage', () => {
  it('ajoute un pointage oublié, puis recharge la liste et les heures', async () => {
    const calls = mockApi({
      'GET /users/u1': lea,
      'GET /reports/users/u1': report,
      'GET /time-entries': pageOf([entry]),
      'POST /time-entries': entry,
    })
    show()
    expect(await screen.findByRole('heading', { name: 'Léa Moreau' })).toBeInTheDocument()
    await screen.findByRole('figure')
    const table = await screen.findByRole('table', { name: /^Pointages/ })
    expect(within(table).queryByRole('columnheader', { name: 'Personne' })).not.toBeInTheDocument()

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Ajouter un pointage' }))
    fireEvent.change(screen.getByLabelText('Arrivée'), { target: { value: '2026-12-15T09:00' } })
    fireEvent.change(screen.getByLabelText('Sortie'), { target: { value: '2026-12-15T12:00' } })
    await user.type(screen.getByLabelText('Motif'), 'Badge oublié')
    await expectAccessible(screen.getByRole('dialog'))
    await user.click(screen.getByRole('button', { name: 'Ajouter' }))

    expect(await screen.findByText('Pointage ajouté.')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      userId: 'u1',
      clockIn: '2026-12-15T08:00:00.000Z',
      clockOut: '2026-12-15T11:00:00.000Z',
      reason: 'Badge oublié',
    })
    await waitFor(() => {
      expect(calls.filter((c) => c.url.startsWith('/time-entries?'))).toHaveLength(2)
      expect(calls.filter((c) => c.url.startsWith('/reports/users/u1'))).toHaveLength(2)
    })
  })

  it('explique pourquoi une fiche hors de mes équipes est refusée', async () => {
    mockApi({ 'GET /users/u1': new Refusal(403, 'Cette personne n’est pas dans vos équipes.') })
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent('pas dans vos équipes')
  })
})
