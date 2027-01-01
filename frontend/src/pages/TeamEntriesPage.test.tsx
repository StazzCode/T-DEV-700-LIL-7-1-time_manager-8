import { fireEvent, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TeamEntry } from '../api/time-entries'
import { mockApi, pageOf, person, Refusal } from '../test/mockApi'
import { renderAsManager } from '../test/renderPage'
import { TeamEntriesPage } from './TeamEntriesPage'

const entry: TeamEntry = {
  id: 'e1',
  clockIn: '2026-12-14T08:00:00Z',
  clockOut: '2026-12-14T21:00:00Z',
  source: 'web',
  durationMinutes: 780,
  suspicious: true,
  verified: false,
  user: person('Léa', 'Moreau'),
}
const team = { id: 't1', name: 'Opérations', manager: person('Karim', 'Benali', 'manager') }

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('TeamEntriesPage', () => {
  it('ne propose que les équipes dirigées par le manager connecté', async () => {
    const other = { id: 't2', name: 'Commerce', manager: person('Claire', 'Martin', 'manager') }
    mockApi({ 'GET /teams': pageOf([team, other]), 'GET /time-entries': pageOf([entry]) })
    renderAsManager(<TeamEntriesPage />)
    expect(await screen.findByRole('option', { name: 'Opérations' })).toBeInTheDocument()
    expect(screen.queryByRole('option', { name: 'Commerce' })).not.toBeInTheDocument()
  })

  it('corrige un pointage avec un motif et recharge la liste', async () => {
    const calls = mockApi({
      'GET /teams': pageOf([team]),
      'GET /time-entries': pageOf([entry]),
      'PATCH /time-entries/e1': entry,
    })
    renderAsManager(<TeamEntriesPage />)
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: /^Corriger : Léa Moreau/ }))
    fireEvent.change(screen.getByLabelText('Sortie'), { target: { value: '2026-12-14T17:30' } })
    await user.type(screen.getByLabelText('Motif'), 'Oubli')
    await user.click(screen.getByRole('button', { name: 'Corriger' }))

    expect(await screen.findByText('Pointage corrigé.')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
      clockIn: '2026-12-14T08:00:00Z',
      clockOut: '2026-12-14T16:30:00.000Z',
      reason: 'Oubli',
    })
    await waitFor(() => expect(calls.filter((c) => c.url.startsWith('/time-entries?'))).toHaveLength(2))
  })

  it('confirme une session de plus de 12 h après une question', async () => {
    const calls = mockApi({
      'GET /teams': pageOf([team]),
      'GET /time-entries': pageOf([entry]),
      'PATCH /time-entries/e1/verify': entry,
    })
    renderAsManager(<TeamEntriesPage />)
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: /^Confirmer : Léa Moreau/ }))
    expect(screen.getByRole('button', { name: 'Annuler' })).toHaveFocus()
    expect(calls.some((c) => c.method === 'PATCH')).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Confirmer la session' }))
    expect(await screen.findByText(/Session confirmée/)).toBeInTheDocument()
  })

  it('affiche le refus du serveur dans la fenêtre', async () => {
    mockApi({
      'GET /teams': pageOf([team]),
      'GET /time-entries': pageOf([entry]),
      'PATCH /time-entries/e1/verify': new Refusal(409, 'Cette session est encore ouverte.'),
    })
    renderAsManager(<TeamEntriesPage />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /^Confirmer : / }))
    await user.click(screen.getByRole('button', { name: 'Confirmer la session' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Cette session est encore ouverte.')
  })

  it('filtre par équipe et par dates, et bloque une période inversée', async () => {
    const calls = mockApi({ 'GET /teams': pageOf([team]), 'GET /time-entries': pageOf([]) })
    renderAsManager(<TeamEntriesPage />)
    await screen.findByText('Aucun pointage pour ces critères.')
    await userEvent.setup().selectOptions(await screen.findByLabelText('Équipe'), 'Opérations')
    fireEvent.change(screen.getByLabelText('Du'), { target: { value: '2026-12-01' } })
    await waitFor(() => expect(calls.at(-1)?.url).toMatch(/teamId=t1&from=2026-12-01&to=\d{4}-\d\d-\d\d&page=1/))

    const before = calls.length
    fireEvent.change(screen.getByLabelText('Au'), { target: { value: '2026-11-01' } })
    expect(screen.getByText('La fin doit être après le début.')).toBeInTheDocument()
    expect(calls).toHaveLength(before)
  })
})
