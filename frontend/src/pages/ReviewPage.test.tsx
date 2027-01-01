import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Correction } from '../api/corrections'
import { mockApi, pageOf, person, Refusal } from '../test/mockApi'
import { renderAsManager } from '../test/renderPage'
import { ReviewPage } from './ReviewPage'

const correction: Correction = {
  id: 'c1',
  timeEntryId: 'e1',
  requester: person('Léa', 'Moreau'),
  currentClockIn: '2026-12-14T08:00:00Z',
  currentClockOut: null,
  entryClockOut: null,
  requestedClockIn: '2026-12-14T08:00:00Z',
  requestedClockOut: '2026-12-14T16:30:00Z',
  reason: 'Sortie oubliée',
  status: 'pending',
  reviewer: null,
  reviewComment: null,
  reviewedAt: null,
  createdAt: '2026-12-15T08:00:00Z',
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('ReviewPage', () => {
  it('compare le pointage actuel et les horaires demandés, puis accepte', async () => {
    const calls = mockApi({ 'GET /corrections': pageOf([correction]), 'PATCH /corrections/c1': correction })
    renderAsManager(<ReviewPage />)
    const user = userEvent.setup()

    expect(await screen.findByText('09:00 – en cours')).toBeInTheDocument()
    expect(screen.getByText('09:00 – 17:30')).toBeInTheDocument()
    expect(calls[0]?.url).toBe('/corrections?scope=team&status=pending&page=1&pageSize=20')

    await user.click(screen.getByRole('button', { name: 'Accepter la demande de Léa Moreau' }))
    await user.click(screen.getByRole('button', { name: 'Accepter' }))
    expect(await screen.findByText('Demande acceptée.')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({ status: 'approved' })
  })

  it('signale un départ pointé depuis la demande', async () => {
    mockApi({ 'GET /corrections': pageOf([{ ...correction, entryClockOut: '2026-12-14T17:05:00Z' }]) })
    renderAsManager(<ReviewPage />)
    expect(await screen.findByText(/le départ a été pointé à 18:05/)).toBeInTheDocument()
  })

  it('refuse avec un commentaire', async () => {
    const calls = mockApi({ 'GET /corrections': pageOf([correction]), 'PATCH /corrections/c1': correction })
    renderAsManager(<ReviewPage />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Refuser la demande de Léa Moreau' }))
    await user.type(screen.getByLabelText('Commentaire (facultatif)'), 'Déjà corrigé')
    await user.click(screen.getByRole('button', { name: 'Refuser' }))
    expect(await screen.findByText('Demande refusée.')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
      status: 'rejected',
      reviewComment: 'Déjà corrigé',
    })
  })

  it('explique qu’une demande est déjà traitée (409) et la retire de la liste', async () => {
    let pending = [correction]
    mockApi({
      'GET /corrections': () => pageOf(pending),
      'PATCH /corrections/c1': new Refusal(409, 'Cette demande est déjà traitée.'),
    })
    renderAsManager(<ReviewPage />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Accepter la demande de Léa Moreau' }))
    pending = []
    await user.click(screen.getByRole('button', { name: 'Accepter' }))
    expect(await screen.findByText('Aucune demande en attente.')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Cette demande est déjà traitée.')
  })

  it('ne propose pas de valider sa propre demande', async () => {
    mockApi({
      'GET /corrections': pageOf([{ ...correction, requester: person('Karim', 'Benali', 'manager') }]),
    })
    renderAsManager(<ReviewPage />)
    expect(await screen.findByText('Sortie oubliée')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Accepter/ })).not.toBeInTheDocument()
  })
})
