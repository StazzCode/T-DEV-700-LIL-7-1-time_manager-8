import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { TeamReport } from '../api/reports'
import type { TeamDetail } from '../api/teams'
import { mockApi, pageOf, person, Refusal } from '../test/mockApi'
import { renderAsManager } from '../test/renderPage'
import { TeamPage } from './TeamPage'
import { TeamsPage } from './TeamsPage'

const karim = person('Karim', 'Benali', 'manager')
const lea = person('Léa', 'Moreau')
const team: TeamDetail = {
  id: 't1',
  name: 'Opérations',
  description: 'Logistique',
  manager: karim,
  memberCount: 1,
  createdAt: '2026-12-01T08:00:00Z',
  members: [{ ...lea, joinedAt: '2026-12-01T08:00:00Z' }],
}
const report: TeamReport = {
  team: { id: 't1', name: 'Opérations' },
  from: '2026-12-28',
  to: '2027-01-03',
  totalMinutes: 2190,
  averageDailyMinutes: 438,
  averageWeeklyMinutes: 2190,
  daily: [{ date: '2026-12-28', minutes: 440 }],
  punctuality: { onTime: 4, worked: 5 },
  alertCount: 0,
  suspiciousCount: 0,
  members: [
    {
      user: lea,
      weeklyHours: 35,
      totalMinutes: 2190,
      contractGapMinutes: 90,
      punctuality: { onTime: 4, worked: 5 },
      alerts: [],
      suspiciousCount: 0,
    },
  ],
}
const show = () => renderAsManager(<TeamPage />, { path: '/teams/:id', url: '/teams/t1' })

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('TeamsPage', () => {
  it('crée une équipe puis ouvre sa page', async () => {
    const calls = mockApi({ 'GET /teams': pageOf([]), 'POST /teams': team })
    renderAsManager(<TeamsPage />, { path: '/teams' })
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Créer une équipe' }))
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(screen.getByText('Donnez un nom à l’équipe.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Nom'), 'Opérations')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Autre page')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ name: 'Opérations', description: '' })
  })
})

describe('TeamPage', () => {
  it('affiche les indicateurs et change de période par semaines entières', async () => {
    const calls = mockApi({ 'GET /teams/t1': team, 'GET /reports/teams/t1': report })
    show()
    expect(await screen.findByRole('link', { name: 'Léa Moreau' })).toHaveAttribute('href', '/members/léa')
    expect(screen.getByText('+1 h 30')).toBeInTheDocument()

    await userEvent.setup().selectOptions(screen.getByLabelText('Période'), '4 dernières semaines')
    await waitFor(() => expect(calls.filter((c) => c.url.startsWith('/reports/'))).toHaveLength(2))
    const params = new URLSearchParams(calls.at(-1)!.url.split('?')[1])
    const days = (Date.parse(params.get('to')!) - Date.parse(params.get('from')!)) / 86_400_000 + 1
    expect(days).toBe(28)
    expect(new Date(params.get('from')!).getUTCDay()).toBe(1)
  })

  it('n’invente pas de moyenne sans jour ouvré', async () => {
    mockApi({ 'GET /teams/t1': team, 'GET /reports/teams/t1': { ...report, averageDailyMinutes: null } })
    show()
    expect((await screen.findByText('Moyenne par jour')).parentElement).toHaveTextContent('—')
  })

  it('ajoute une personne qui n’est pas déjà dans l’équipe', async () => {
    const calls = mockApi({
      'GET /teams/t1': team,
      'GET /reports/teams/t1': report,
      'GET /users': pageOf([karim, lea, person('Hugo', 'Lefèvre')]),
      'POST /teams/t1/members': team,
    })
    show()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Ajouter un membre' }))
    const add = await screen.findByRole('button', { name: 'Ajouter Hugo Lefèvre' })
    expect(screen.queryByRole('button', { name: 'Ajouter Léa Moreau' })).not.toBeInTheDocument()
    await user.click(add)
    expect(await screen.findByText('Hugo Lefèvre a rejoint l’équipe.')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({ userId: 'hugo' })
  })

  it('retire un membre après confirmation', async () => {
    const calls = mockApi({
      'GET /teams/t1': team,
      'GET /reports/teams/t1': report,
      'DELETE /teams/t1/members/léa': undefined,
    })
    show()
    const user = userEvent.setup()
    await user.selectOptions(await screen.findByLabelText('Période'), 'Semaine dernière')
    await user.click(await screen.findByRole('button', { name: 'Retirer Léa Moreau de l’équipe' }))
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Retirer' }))
    expect(await screen.findByText(/ne fait plus partie/)).toBeInTheDocument()
    expect(screen.getByLabelText('Période')).toHaveDisplayValue('Semaine dernière')
  })

  it('modifie le nom et la description', async () => {
    const calls = mockApi({ 'GET /teams/t1': team, 'GET /reports/teams/t1': report, 'PATCH /teams/t1': team })
    show()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Modifier' }))
    const name = screen.getByLabelText('Nom')
    expect(name).toHaveValue('Opérations')
    await user.clear(name)
    await user.type(name, 'Logistique')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Équipe modifiée.')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'PATCH')?.body).toMatchObject({ name: 'Logistique' })
  })

  it('supprime l’équipe après confirmation et quitte la page', async () => {
    const calls = mockApi({ 'GET /teams/t1': team, 'GET /reports/teams/t1': report, 'DELETE /teams/t1': undefined })
    show()
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Supprimer' }))
    expect(calls.some((c) => c.method === 'DELETE')).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Supprimer l’équipe' }))
    expect(await screen.findByText('Autre page')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true)
  })

  it('ne montre ni rapport ni actions sur une équipe dirigée par quelqu’un d’autre', async () => {
    const calls = mockApi({ 'GET /teams/t1': { ...team, manager: person('Claire', 'Martin', 'manager') } })
    show()
    expect(await screen.findByText('Léa Moreau')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Supprimer' })).not.toBeInTheDocument()
    expect(calls.some((c) => c.url.startsWith('/reports'))).toBe(false)
  })

  it('explique un refus d’accès', async () => {
    mockApi({ 'GET /teams/t1': new Refusal(403, 'Cette équipe n’est pas la vôtre.') })
    show()
    expect(await screen.findByRole('alert')).toHaveTextContent('Cette équipe n’est pas la vôtre.')
  })
})
