import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { listCorrections, type Correction } from '../api/corrections'
import { MyCorrectionsPage } from './MyCorrectionsPage'

vi.mock('../api/corrections', () => ({ listCorrections: vi.fn() }))

const person = (firstName: string, lastName: string, role: 'employee' | 'manager') => ({
  id: firstName,
  email: `${firstName}@example.com`,
  firstName,
  lastName,
  role,
})

const correction: Correction = {
  id: 'c1',
  timeEntryId: null,
  requester: person('Léa', 'Moreau', 'employee'),
  currentClockIn: null,
  currentClockOut: null,
  entryClockOut: null,
  requestedClockIn: '2026-12-14T08:00:00Z',
  requestedClockOut: '2026-12-14T16:30:00Z',
  reason: 'Badge oublié',
  status: 'rejected',
  reviewer: person('Karim', 'Benali', 'manager'),
  reviewComment: 'Vous étiez en congé.',
  reviewedAt: '2026-12-15T08:00:00Z',
  createdAt: '2026-12-14T17:00:00Z',
}

const show = (data: Correction[]) => {
  vi.mocked(listCorrections).mockResolvedValue({ data, meta: { page: 1, pageSize: 20, total: data.length } })
  render(<MyCorrectionsPage />, { wrapper: MemoryRouter })
}

describe('MyCorrectionsPage', () => {
  it('montre le statut, les horaires demandés et la réponse du manager', async () => {
    show([correction])
    expect(await screen.findByText('Refusée')).toBeInTheDocument()
    expect(screen.getByText('09:00 – 17:30')).toBeInTheDocument()
    expect(screen.getByText('Réponse de Karim Benali')).toBeInTheDocument()
    expect(screen.getByText('Vous étiez en congé.')).toBeInTheDocument()
  })

  it('renvoie vers l’historique quand il n’y a aucune demande', async () => {
    show([])
    expect(await screen.findByRole('link', { name: 'historique' })).toHaveAttribute('href', '/history')
  })
})
