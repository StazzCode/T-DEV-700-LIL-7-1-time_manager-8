import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError } from '../api/client'
import { clockIn, clockOut, getCurrent, type CurrentState, type TimeEntry } from '../api/time-entries'
import { TimeClock } from './TimeClock'

vi.mock('../api/time-entries', () => ({
  clockIn: vi.fn(),
  clockOut: vi.fn(),
  getCurrent: vi.fn(),
}))

const ENTRY: TimeEntry = {
  id: 'e1',
  clockIn: new Date(Date.now() - 2 * 3600_000).toISOString(),
  clockOut: null,
  source: 'web',
  durationMinutes: null,
  suspicious: false,
}

const IDLE: CurrentState = { openEntry: null, todayMinutes: 450, weekMinutes: 1260 }
const WORKING: CurrentState = { openEntry: ENTRY, todayMinutes: 120, weekMinutes: 1260 }

beforeEach(() => {
  vi.mocked(clockIn).mockReset()
  vi.mocked(clockOut).mockReset()
  vi.mocked(getCurrent).mockReset()
})

describe('TimeClock', () => {
  it("propose de pointer l'arrivée et affiche les totaux", async () => {
    vi.mocked(getCurrent).mockResolvedValue(IDLE)
    render(<TimeClock />)

    expect(await screen.findByRole('button', { name: 'Pointer l’arrivée' })).toBeInTheDocument()
    expect(screen.getByText('7 h 30')).toBeInTheDocument()
    expect(screen.getByText('21 h 00')).toBeInTheDocument()
  })

  it('pointe l’arrivée puis bascule sur la sortie', async () => {
    vi.mocked(getCurrent).mockResolvedValueOnce(IDLE).mockResolvedValueOnce(WORKING)
    vi.mocked(clockIn).mockResolvedValue(ENTRY)
    render(<TimeClock />)

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Pointer l’arrivée' }))

    expect(await screen.findByRole('button', { name: 'Pointer la sortie' })).toBeInTheDocument()
    expect(clockIn).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('status')).toHaveTextContent('Arrivée pointée.')
  })

  it('affiche le message du backend quand une session est déjà ouverte (409)', async () => {
    vi.mocked(getCurrent).mockResolvedValue(IDLE)
    vi.mocked(clockIn).mockRejectedValue(
      new ApiError(409, { message: 'Vous avez déjà une session en cours.' }, null),
    )
    render(<TimeClock />)

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Pointer l’arrivée' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Vous avez déjà une session en cours.')
  })

  it('pointe la sortie depuis une session en cours', async () => {
    vi.mocked(getCurrent).mockResolvedValueOnce(WORKING).mockResolvedValueOnce(IDLE)
    vi.mocked(clockOut).mockResolvedValue({ ...ENTRY, clockOut: new Date().toISOString() })
    render(<TimeClock />)

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Pointer la sortie' }))

    expect(await screen.findByRole('button', { name: 'Pointer l’arrivée' })).toBeInTheDocument()
    expect(clockOut).toHaveBeenCalledTimes(1)
  })

  it('bloque le bouton jusqu’au nouvel état, puis signale un état qui n’a pas pu être relu', async () => {
    let fail: (error: Error) => void = () => undefined
    vi.mocked(getCurrent)
      .mockResolvedValueOnce(IDLE)
      .mockReturnValueOnce(new Promise((_, reject) => (fail = reject)))
    vi.mocked(clockIn).mockResolvedValue(ENTRY)
    render(<TimeClock />)

    await userEvent.setup().click(await screen.findByRole('button', { name: 'Pointer l’arrivée' }))
    expect(await screen.findByText('Arrivée pointée.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pointer l’arrivée' })).toBeDisabled()

    act(() => fail(new TypeError('Failed to fetch')))
    expect(await screen.findByRole('alert')).toHaveTextContent('plus à jour')
  })

  it('signale un chargement impossible et permet de réessayer', async () => {
    vi.mocked(getCurrent).mockRejectedValueOnce(new TypeError('Failed to fetch')).mockResolvedValue(IDLE)
    render(<TimeClock />)

    expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de charger votre pointage.')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Réessayer' }))
    expect(await screen.findByRole('button', { name: 'Pointer l’arrivée' })).toBeInTheDocument()
  })
})
