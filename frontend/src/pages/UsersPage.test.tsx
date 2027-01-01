import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { User } from '../api/users'
import { mockApi, pageOf, person, Refusal } from '../test/mockApi'
import { renderAsManager } from '../test/renderPage'
import { UsersPage } from './UsersPage'

const account = (base: ReturnType<typeof person>): User => ({
  ...base,
  phone: null,
  weeklyHours: 35,
  createdAt: '2026-12-01T08:00:00Z',
})
const lea = account(person('Léa', 'Moreau'))
const karim = account(person('Karim', 'Benali', 'manager'))

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('UsersPage', () => {
  it('crée un compte et montre le mot de passe provisoire une seule fois', async () => {
    const calls = mockApi({
      'GET /users': pageOf([lea]),
      'POST /users': { ...account(person('Zoé', 'Petit')), temporaryPassword: 'provisoire-123' },
    })
    renderAsManager(<UsersPage />)
    const user = userEvent.setup()

    await user.click(screen.getByRole('button', { name: 'Créer un compte' }))
    await user.type(screen.getByLabelText('Prénom'), 'Zoé')
    await user.type(screen.getByLabelText('Nom'), 'Petit')
    await user.type(screen.getByLabelText('Email'), 'zoe@example.com')
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }))

    expect(await screen.findByText('provisoire-123')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'POST')?.body).toEqual({
      firstName: 'Zoé',
      lastName: 'Petit',
      email: 'zoe@example.com',
      role: 'employee',
      weeklyHours: 35,
    })
    await user.click(screen.getByRole('button', { name: 'Copier' }))
    expect(await screen.findByText('Mot de passe copié.')).toBeInTheDocument()
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
    expect(screen.getByText('provisoire-123')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: /J’ai noté/ }))
    expect(screen.queryByText('provisoire-123')).not.toBeInTheDocument()
  })

  it('valide le formulaire avant l’envoi', async () => {
    const calls = mockApi({ 'GET /users': pageOf([lea]) })
    renderAsManager(<UsersPage />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Créer un compte' }))
    await user.clear(screen.getByLabelText('Heures par semaine'))
    await user.type(screen.getByLabelText('Heures par semaine'), '60')
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }))
    expect(await screen.findByText('Saisissez le prénom.')).toBeInTheDocument()
    expect(screen.getByText('Saisissez un email valide.')).toBeInTheDocument()
    expect(screen.getByText('Entre 0 et 48 heures.')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
  })

  it('affiche un email déjà pris sans perdre la saisie', async () => {
    mockApi({ 'GET /users': pageOf([lea]), 'POST /users': new Refusal(409, 'Cet email est déjà utilisé.') })
    renderAsManager(<UsersPage />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: 'Créer un compte' }))
    await user.type(screen.getByLabelText('Prénom'), 'Léa')
    await user.type(screen.getByLabelText('Nom'), 'Moreau')
    await user.type(screen.getByLabelText('Email'), 'lea@example.com')
    await user.click(screen.getByRole('button', { name: 'Créer le compte' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Cet email est déjà utilisé.')
    expect(screen.getByLabelText('Prénom')).toHaveValue('Léa')
  })

  it('modifie un compte sans renvoyer l’email', async () => {
    const calls = mockApi({ 'GET /users': pageOf([lea]), 'PATCH /users/léa': lea })
    renderAsManager(<UsersPage />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Modifier Léa Moreau' }))
    await user.selectOptions(screen.getByLabelText('Rôle'), 'Manager')
    await user.click(screen.getByRole('button', { name: 'Enregistrer' }))
    expect(await screen.findByText('Compte de Léa Moreau modifié.')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'PATCH')?.body).toEqual({
      firstName: 'Léa',
      lastName: 'Moreau',
      role: 'manager',
      weeklyHours: 35,
    })
  })

  it('génère un nouveau mot de passe après confirmation', async () => {
    mockApi({
      'GET /users': pageOf([lea]),
      'POST /users/léa/reset-password': { temporaryPassword: 'nouveau-456' },
    })
    renderAsManager(<UsersPage />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Nouveau mot de passe pour Léa Moreau' }))
    await user.click(screen.getByRole('button', { name: 'Générer un mot de passe' }))
    expect(await screen.findByText('nouveau-456')).toBeInTheDocument()
  })

  it('supprime un compte après confirmation, mais jamais le sien', async () => {
    const calls = mockApi({ 'GET /users': pageOf([karim, lea]), 'DELETE /users/léa': { id: 'léa' } })
    renderAsManager(<UsersPage />)
    const user = userEvent.setup()
    const mine = (await screen.findByRole('rowheader', { name: 'Karim Benali' })).closest('tr')!
    expect(within(mine).queryByRole('button', { name: /Supprimer|mot de passe/ })).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Supprimer Léa Moreau' }))
    await user.click(screen.getByRole('button', { name: 'Supprimer le compte' }))
    expect(await screen.findByText(/anonymisées\.$/)).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'DELETE')).toBe(true)
  })

  it('cherche une fois la frappe terminée', async () => {
    const calls = mockApi({ 'GET /users': pageOf([lea]) })
    renderAsManager(<UsersPage />)
    await userEvent.setup().type(screen.getByLabelText('Rechercher par nom ou email'), 'moreau')
    await waitFor(() => expect(calls.at(-1)?.url).toBe('/users?q=moreau&page=1&pageSize=20'))
    expect(calls.filter((c) => c.url.includes('q='))).toHaveLength(1)
  })
})
