import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { listCorrections, requestCorrection, type Correction } from '../api/corrections'
import { getHistory, type HistoryPage as HistoryData, type TimeEntry } from '../api/time-entries'
import { HistoryPage } from './HistoryPage'

vi.mock('../api/time-entries', () => ({ getHistory: vi.fn() }))
vi.mock('../api/corrections', () => ({ listCorrections: vi.fn(), requestCorrection: vi.fn() }))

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
  vi.mocked(requestCorrection).mockReset()
  vi.mocked(listCorrections).mockReset()
  vi.mocked(listCorrections).mockResolvedValue({ data: [], meta: { page: 1, pageSize: 100, total: 0 } })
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

  it('permet de réessayer après un échec de chargement', async () => {
    vi.mocked(getHistory)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(page([entry('a')], 1))
    render(<HistoryPage />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger l’historique.')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('table')).toBeInTheDocument()
  })
})

describe('demande de correction', () => {
  it('préremplit les horaires à l’heure de Paris et envoie la demande en UTC', async () => {
    vi.mocked(getHistory).mockResolvedValue(page([entry('a', { clockIn: '2026-10-06T07:00:42Z' })], 1))
    vi.mocked(requestCorrection).mockResolvedValue({} as Correction)
    render(<HistoryPage />)
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: /Corriger la session/ }))
    expect(screen.getByLabelText('Arrivée')).toHaveValue('2026-10-06T09:00')
    fireEvent.change(screen.getByLabelText('Sortie'), { target: { value: '2026-10-06T18:00' } })
    await user.type(screen.getByLabelText('Motif'), 'Sortie oubliée')
    await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }))

    expect(await screen.findByText('Demande envoyée à votre manager.')).toBeInTheDocument()
    expect(requestCorrection).toHaveBeenCalledWith({
      timeEntryId: 'a',
      requestedClockIn: '2026-10-06T07:00:42Z',
      requestedClockOut: '2026-10-06T16:00:00.000Z',
      reason: 'Sortie oubliée',
    })
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('refuse une sortie avant l’arrivée et un motif vide', async () => {
    vi.mocked(getHistory).mockResolvedValue(page([entry('a')], 1))
    render(<HistoryPage />)
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Signaler un oubli' }))
    fireEvent.change(screen.getByLabelText('Arrivée'), { target: { value: '2026-10-06T18:00' } })
    fireEvent.change(screen.getByLabelText('Sortie'), { target: { value: '2026-10-06T09:00' } })
    await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }))

    expect(await screen.findByText('Indiquez un motif.')).toBeInTheDocument()
    expect(screen.getByText('La sortie doit être après l’arrivée.')).toBeInTheDocument()
    expect(requestCorrection).not.toHaveBeenCalled()
  })

  it('garde la fenêtre ouverte et affiche le refus du serveur (409)', async () => {
    vi.mocked(getHistory).mockResolvedValue(page([entry('a')], 1))
    vi.mocked(requestCorrection).mockRejectedValue(
      new ApiError(409, { message: 'Une demande est déjà en attente.' }, null),
    )
    render(<HistoryPage />)
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: /Corriger la session/ }))
    await user.type(screen.getByLabelText('Motif'), 'Oubli')
    await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Une demande est déjà en attente.')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('remplace le bouton par « Demande en attente » quand une demande existe', async () => {
    vi.mocked(getHistory).mockResolvedValue(page([entry('a')], 1))
    vi.mocked(listCorrections).mockResolvedValue({
      data: [{ timeEntryId: 'a' } as Correction],
      meta: { page: 1, pageSize: 100, total: 1 },
    })
    render(<HistoryPage />)

    expect(await screen.findByText('Demande en attente')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Corriger la session/ })).not.toBeInTheDocument()
  })

  it('rend le focus au titre quand l’envoi retire le bouton qui avait ouvert la fenêtre', async () => {
    vi.mocked(getHistory).mockResolvedValue(page([entry('a')], 1))
    vi.mocked(requestCorrection).mockResolvedValue({} as Correction)
    render(
      <main>
        <HistoryPage />
      </main>,
    )
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: /Corriger la session/ }))
    vi.mocked(listCorrections).mockResolvedValue({
      data: [{ timeEntryId: 'a' } as Correction],
      meta: { page: 1, pageSize: 100, total: 1 },
    })
    await user.type(screen.getByLabelText('Motif'), 'Oubli')
    await user.click(screen.getByRole('button', { name: 'Envoyer la demande' }))

    expect(await screen.findByText('Demande en attente')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByRole('heading', { name: 'Historique' })).toHaveFocus())
  })

  it('recule d’une page quand la dernière est devenue vide', async () => {
    vi.mocked(getHistory)
      .mockResolvedValueOnce(page([entry('a')], 21))
      .mockResolvedValueOnce(page([], 20, 2))
      .mockResolvedValue(page([entry('a')], 20))
    render(<HistoryPage />)
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Suivant' }))
    await waitFor(() => expect(getHistory).toHaveBeenLastCalledWith(1, 20))
  })
})
