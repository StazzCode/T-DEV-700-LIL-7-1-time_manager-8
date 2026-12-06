import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getHistory, type HistoryPage as HistoryData, type TimeEntry } from '../api/time-entries'
import { HistoryPage } from './HistoryPage'

vi.mock('../api/time-entries', () => ({ getHistory: vi.fn() }))

const entry = (id: string, overrides: Partial<TimeEntry> = {}): TimeEntry => ({
  id,
  clockIn: '2026-10-06T07:00:00Z',
  clockOut: '2026-10-06T15:30:00Z',
  source: 'web',
  durationMinutes: 510,
  suspicious: false,
  ...overrides,
})

const page = (data: TimeEntry[], total: number, current = 1): HistoryData => ({
  data,
  meta: { page: current, pageSize: 20, total },
})

beforeEach(() => {
  vi.mocked(getHistory).mockReset()
})

describe('HistoryPage', () => {
  it('affiche les sessions avec leur durée et signale celles à vérifier', async () => {
    vi.mocked(getHistory).mockResolvedValue(
      page([entry('a'), entry('b', { clockOut: null, durationMinutes: null, suspicious: true })], 2),
    )
    render(
      <MemoryRouter>
        <HistoryPage />
      </MemoryRouter>,
    )

    expect(await screen.findByRole('table')).toBeInTheDocument()
    expect(screen.getByText('8 h 30')).toBeInTheDocument()
    expect(screen.getByText('en cours')).toBeInTheDocument()
    expect(screen.getByText('À vérifier')).toBeInTheDocument()
  })

  it('change de page avec les boutons et désactive ceux qui ne mènent nulle part', async () => {
    vi.mocked(getHistory)
      .mockResolvedValueOnce(page([entry('a')], 25))
      .mockResolvedValueOnce(page([entry('b')], 25, 2))
    render(
      <MemoryRouter>
        <HistoryPage />
      </MemoryRouter>,
    )

    const user = userEvent.setup()
    expect(await screen.findByText('Page 1 sur 2')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Précédent' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: 'Suivant' }))

    expect(await screen.findByText('Page 2 sur 2')).toBeInTheDocument()
    expect(getHistory).toHaveBeenLastCalledWith(2, 20)
    expect(screen.getByRole('button', { name: 'Suivant' })).toBeDisabled()
  })

  it("affiche un message quand il n'y a encore aucun pointage", async () => {
    vi.mocked(getHistory).mockResolvedValue(page([], 0))
    render(
      <MemoryRouter>
        <HistoryPage />
      </MemoryRouter>,
    )

    expect(await screen.findByText('Aucun pointage pour le moment.')).toBeInTheDocument()
  })
})
