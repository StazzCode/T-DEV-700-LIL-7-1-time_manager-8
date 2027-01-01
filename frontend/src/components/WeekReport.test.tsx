import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { getMyReport, type Period, type UserReport } from '../api/reports'
import { addDays } from '../lib/paris'
import { WeekReport } from './WeekReport'

vi.mock('../api/reports', () => ({ getMyReport: vi.fn() }))

const report = ({ from, to }: Period, overrides: Partial<UserReport> = {}): UserReport => ({
  user: { id: 'u1', email: 'lea@example.com', firstName: 'Léa', lastName: 'Moreau', role: 'employee' },
  weeklyHours: 35,
  from,
  to,
  totalMinutes: 1260,
  daily: Array.from({ length: 7 }, (_, i) => ({ date: addDays(from, i), minutes: i < 3 ? 420 : 0 })),
  weekly: [{ week: '2027-W01', minutes: 1260, contractGapMinutes: -840, complete: false }],
  punctuality: { onTime: 2, worked: 3 },
  alerts: [],
  suspiciousCount: 0,
  ...overrides,
})

beforeEach(() => {
  vi.mocked(getMyReport).mockReset()
  vi.mocked(getMyReport).mockImplementation((period) => Promise.resolve(report(period)))
})

describe('WeekReport', () => {
  it('affiche les heures, le reste à faire et la ponctualité de la semaine en cours', async () => {
    render(<WeekReport />)
    expect(await screen.findByText('21 h 00')).toBeInTheDocument()
    expect(screen.getByText('Reste à faire').parentElement).toHaveTextContent('14 h 00')
    expect(screen.getByText('67 %')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Semaine suivante' })).toBeDisabled()
  })

  it('remonte d’une semaine et montre alors l’écart au contrat', async () => {
    render(<WeekReport />)
    await screen.findByText('21 h 00')
    vi.mocked(getMyReport).mockImplementation((period) =>
      Promise.resolve(
        report(period, {
          weekly: [{ week: '2026-W53', minutes: 2190, contractGapMinutes: 90, complete: true }],
          alerts: [{ rule: 'daily_max', period: '2026-12-28', minutes: 630 }],
          suspiciousCount: 1,
        }),
      ),
    )
    await userEvent.setup().click(screen.getByRole('button', { name: 'Semaine précédente' }))

    expect(await screen.findByText('+1 h 30')).toBeInTheDocument()
    expect(screen.getByText(/10 h 30 travaillées/)).toBeInTheDocument()
    expect(screen.getByText(/Une session de plus de 12 h/)).toBeInTheDocument()
    const [first, second] = vi.mocked(getMyReport).mock.calls.map(([period]) => period)
    expect(second?.from).toBe(addDays(first!.from, -7))
    expect(second?.to).toBe(addDays(first!.from, -1))
  })

  it('n’affiche pas d’écart pour une semaine d’avant l’arrivée de la personne', async () => {
    vi.mocked(getMyReport).mockImplementation((period) =>
      Promise.resolve(
        report(period, {
          weekly: [{ week: '2026-W40', minutes: 0, contractGapMinutes: null, complete: true }],
        }),
      ),
    )
    render(<WeekReport />)
    expect((await screen.findByText('Écart au contrat')).parentElement).toHaveTextContent('—')
  })

  it('donne chaque jour du graphique au clavier et dans un tableau', async () => {
    render(<WeekReport />)
    const chart = await screen.findByRole('figure', { name: 'Heures par jour' })
    const days = within(chart).getAllByRole('img')
    expect(days).toHaveLength(7)
    expect(days[0]).toHaveAccessibleName(/^lundi .* : 7 h 00$/)
    expect(within(chart).getAllByRole('row', { hidden: true })).toHaveLength(8)
  })

  it('se parcourt aux flèches, avec un seul arrêt de tabulation', async () => {
    render(<WeekReport />)
    const days = within(await screen.findByRole('figure', { name: 'Heures par jour' })).getAllByRole('img')
    expect(days.filter((day) => day.getAttribute('tabindex') === '0')).toEqual([days[0]])
    const user = userEvent.setup()
    act(() => days[0]!.focus())
    await user.keyboard('{ArrowRight}{ArrowRight}')
    expect(days[2]).toHaveFocus()
    await user.keyboard('{End}{ArrowRight}')
    expect(days[6]).toHaveFocus()
    await user.keyboard('{Home}{ArrowLeft}')
    expect(days[0]).toHaveFocus()
  })
})
