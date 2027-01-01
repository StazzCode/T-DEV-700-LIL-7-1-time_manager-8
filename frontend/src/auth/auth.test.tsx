import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { api } from '../api/client'
import { routes } from '../routes'
import { AuthProvider } from './AuthProvider'

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  signInEmail: vi.fn(),
  signOut: vi.fn(),
  changePassword: vi.fn(),
}))
vi.mock('./authClient', () => ({
  authClient: {
    getSession: auth.getSession,
    signIn: { email: auth.signInEmail },
    signOut: auth.signOut,
    changePassword: auth.changePassword,
  },
}))

// Better Auth renvoie le rôle dans l'utilisateur de la session (colonne `role` de la table User).
const LEA = { id: 'u1', name: 'Léa Martin', email: 'lea@example.com', role: 'employee' }
const KARIM = { id: 'u2', name: 'Karim Benali', email: 'karim@example.com', role: 'manager' }

// Ce que le « backend » répond à GET /api/v1 (texte). `down` : réseau coupé ; `expired` : session expirée (401).
let backend: { down: boolean; expired: boolean }
const fetchMock = vi.fn<typeof fetch>()

function respond(url: string): Response {
  if (backend.down) throw new TypeError('Failed to fetch')
  if (backend.expired)
    return new Response(JSON.stringify({ message: 'Unauthorized' }), {
      status: 401,
      headers: { 'Content-Type': 'application/json' },
    })
  if (url === '/api/v1') return new Response('Hello World!', { headers: { 'Content-Type': 'text/html' } })
  return new Response(null, { status: 404 })
}

function AppRoutes() {
  return useRoutes(routes)
}

function renderApp(path: string) {
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </MemoryRouter>,
  )
}

async function submit(email: string, password: string) {
  const user = userEvent.setup()
  await user.type(await screen.findByLabelText('Email'), email)
  await user.type(screen.getByLabelText('Mot de passe'), password)
  await user.click(screen.getByRole('button', { name: 'Se connecter' }))
}

beforeEach(() => {
  backend = { down: false, expired: false }
  Object.values(auth).forEach((fn) => fn.mockReset())
  auth.getSession.mockResolvedValue({ data: null })
  auth.signOut.mockResolvedValue({})
  fetchMock.mockReset()
  fetchMock.mockImplementation((input) => Promise.resolve(respond(String(input))))
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('connexion', () => {
  it('affiche un message unique quand les identifiants sont faux', async () => {
    auth.signInEmail.mockResolvedValue({ error: { status: 401, message: 'Invalid email or password' } })
    renderApp('/login')
    await submit('lea@example.com', 'mauvais')
    expect(await screen.findByRole('alert')).toHaveTextContent('Email ou mot de passe incorrect.')
  })

  it('affiche un message dédié après trop de tentatives (429)', async () => {
    auth.signInEmail.mockResolvedValue({ error: { status: 429, message: 'Too many requests' } })
    renderApp('/login')
    await submit('lea@example.com', 'x')
    expect(await screen.findByRole('alert')).toHaveTextContent('Trop de tentatives.')
  })

  it('signale un service de connexion indisponible', async () => {
    auth.signInEmail.mockResolvedValue({ error: { status: 503, message: 'down' } })
    renderApp('/login')
    await submit('lea@example.com', 'x')
    expect(await screen.findByRole('alert')).toHaveTextContent('indisponible')
  })

  it("valide le formulaire avant d'appeler Better Auth", async () => {
    renderApp('/login')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Se connecter' }))
    expect(await screen.findByText('Saisissez votre email.')).toBeInTheDocument()
    expect(screen.getByText('Saisissez votre mot de passe.')).toBeInTheDocument()
    expect(auth.signInEmail).not.toHaveBeenCalled()
  })

  it('mène au tableau de bord après une connexion réussie, sans lien « Utilisateurs » pour un employé', async () => {
    auth.signInEmail.mockResolvedValue({ data: { user: LEA } })
    renderApp('/login')
    await submit('lea@example.com', 'motdepasse')
    expect(await screen.findByRole('heading', { name: 'Tableau de bord' })).toBeInTheDocument()
    expect(screen.getByText('Bonjour Léa Martin.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Utilisateurs' })).not.toBeInTheDocument()
  })

  it('donne le lien « Utilisateurs » à un manager (rôle lu dans la session)', async () => {
    auth.signInEmail.mockResolvedValue({ data: { user: KARIM } })
    renderApp('/login')
    await submit('karim@example.com', 'motdepasse')
    expect(await screen.findByRole('link', { name: 'Utilisateurs' })).toBeInTheDocument()
  })

  it('traite un rôle absent ou inconnu comme « employé » (le moins de droits)', async () => {
    auth.signInEmail.mockResolvedValue({ data: { user: { ...KARIM, role: 'admin' } } })
    renderApp('/login')
    await submit('karim@example.com', 'motdepasse')
    expect(await screen.findByRole('heading', { name: 'Tableau de bord' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Utilisateurs' })).not.toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole('link', { name: /Mon compte/ }))
    expect(await screen.findByText('Employé')).toBeInTheDocument()
  })
})

describe('pages protégées', () => {
  it('renvoie un visiteur non connecté vers la connexion', async () => {
    renderApp('/')
    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
  })

  it('restaure la session au chargement (cookie Better Auth)', async () => {
    auth.getSession.mockResolvedValue({ data: { user: LEA, session: {} } })
    renderApp('/')
    expect(await screen.findByText('Bonjour Léa Martin.')).toBeInTheDocument()
  })

  it('refuse /users à un employé', async () => {
    auth.getSession.mockResolvedValue({ data: { user: LEA, session: {} } })
    renderApp('/users')
    expect(await screen.findByRole('heading', { name: 'Accès refusé' })).toBeInTheDocument()
  })

  it('autorise /users à un manager', async () => {
    auth.getSession.mockResolvedValue({ data: { user: KARIM, session: {} } })
    renderApp('/users')
    expect(await screen.findByRole('heading', { name: 'Utilisateurs' })).toBeInTheDocument()
  })

  it('déconnecte via Better Auth puis revient à la connexion', async () => {
    auth.getSession.mockResolvedValue({ data: { user: LEA, session: {} } })
    renderApp('/')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Se déconnecter' }))
    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
    expect(auth.signOut).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['le serveur répond 500', () => Promise.resolve({ error: { status: 500, message: 'down' } })],
    ['le réseau est coupé', () => Promise.reject(new TypeError('Failed to fetch'))],
  ])('garde la session affichée si la déconnexion échoue (%s)', async (_, reply) => {
    auth.getSession.mockResolvedValue({ data: { user: LEA, session: {} } })
    auth.signOut.mockImplementation(reply)
    renderApp('/')
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Se déconnecter' }))
    expect(await screen.findByText(/Déconnexion impossible/)).toBeInTheDocument()
    expect(screen.getByText('Bonjour Léa Martin.')).toBeInTheDocument()
  })

  it('n’ouvre pas à la personne suivante la page quittée par la précédente', async () => {
    auth.getSession.mockResolvedValue({ data: { user: KARIM, session: {} } })
    auth.signInEmail.mockResolvedValue({ data: { user: LEA } })
    renderApp('/users')
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Se déconnecter' }))
    await submit('lea@example.com', 'motdepasse')
    expect(await screen.findByRole('heading', { name: 'Tableau de bord' })).toBeInTheDocument()
  })

  it('renvoie à la connexion quand la session expire en cours d’usage (le backend répond 401)', async () => {
    auth.getSession.mockResolvedValue({ data: { user: LEA, session: {} } })
    renderApp('/')
    expect(await screen.findByText('Bonjour Léa Martin.')).toBeInTheDocument()

    backend.expired = true
    await act(async () => {
      await api('/time-entries/current').catch(() => undefined)
    })
    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
  })
})

describe('changement de mot de passe', () => {
  async function change() {
    auth.getSession.mockResolvedValue({ data: { user: LEA, session: {} } })
    renderApp('/account')
    const user = userEvent.setup()
    await user.type(await screen.findByLabelText('Mot de passe actuel'), 'ancien-secret')
    await user.type(screen.getByLabelText('Nouveau mot de passe'), 'nouveau-secret')
    await user.click(screen.getByRole('button', { name: /Changer/ }))
  }

  it('passe par Better Auth et ferme les autres sessions', async () => {
    auth.changePassword.mockResolvedValue({ data: {} })
    await change()
    expect(auth.changePassword).toHaveBeenCalledWith({
      currentPassword: 'ancien-secret',
      newPassword: 'nouveau-secret',
      revokeOtherSessions: true,
    })
  })

  it('affiche le refus quand le mot de passe actuel est faux', async () => {
    auth.changePassword.mockResolvedValue({ error: { status: 400, message: 'Invalid password' } })
    await change()
    expect(await screen.findByText(/incorrect/)).toBeInTheDocument()
  })
})

describe('indicateur de connexion au backend', () => {
  it("indique que l'API est connectée quand GET /api/v1 répond", async () => {
    renderApp('/login')
    expect(await screen.findByText('API : connectée')).toBeInTheDocument()
  })

  it("indique que l'API est injoignable quand le réseau échoue", async () => {
    backend.down = true
    renderApp('/login')
    expect(await screen.findByText('API : injoignable')).toBeInTheDocument()
  })
})
