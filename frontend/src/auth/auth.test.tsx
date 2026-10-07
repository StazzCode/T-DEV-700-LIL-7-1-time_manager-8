import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, useRoutes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { routes } from '../routes'
import { AuthProvider } from './AuthProvider'
import { clearToken } from './token'

const auth = vi.hoisted(() => ({
  getSession: vi.fn(),
  signInEmail: vi.fn(),
  signOut: vi.fn(),
  token: vi.fn(),
}))
vi.mock('./authClient', () => ({
  authClient: {
    getSession: auth.getSession,
    signIn: { email: auth.signInEmail },
    signOut: auth.signOut,
    token: auth.token,
  },
}))

const LEA = { id: 'u1', name: 'Léa Martin', email: 'lea@example.com' }
const KARIM = { id: 'u2', name: 'Karim Benali', email: 'karim@example.com' }

// Ce que le « backend » répond : GET /api (texte) et GET /api/me (rôle).
let backend: { me: 'employee' | 'manager' | 'missing'; down: boolean }
const fetchMock = vi.fn<typeof fetch>()

function respond(url: string): Response {
  if (backend.down) throw new TypeError('Failed to fetch')
  if (url === '/api') return new Response('Hello World!', { headers: { 'Content-Type': 'text/html' } })
  if (url === '/api/me') {
    if (backend.me === 'missing') return new Response(JSON.stringify({ message: 'Cannot GET /api/me' }), { status: 404, headers: { 'Content-Type': 'application/json' } })
    return new Response(JSON.stringify({ id: 'x', role: backend.me }), { headers: { 'Content-Type': 'application/json' } })
  }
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
  backend = { me: 'employee', down: false }
  clearToken()
  Object.values(auth).forEach((fn) => fn.mockReset())
  auth.getSession.mockResolvedValue({ data: null })
  auth.token.mockResolvedValue({ error: { message: 'pas de session' } })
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

  it("valide le formulaire avant d'appeler Neon Auth", async () => {
    renderApp('/login')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Se connecter' }))
    expect(await screen.findByText('Saisissez votre email.')).toBeInTheDocument()
    expect(screen.getByText('Saisissez votre mot de passe.')).toBeInTheDocument()
    expect(auth.signInEmail).not.toHaveBeenCalled()
  })

  it("mène au tableau de bord après une connexion réussie, sans lien « Utilisateurs » pour un employé", async () => {
    auth.signInEmail.mockResolvedValue({ data: { user: LEA } })
    renderApp('/login')
    await submit('lea@example.com', 'motdepasse')
    expect(await screen.findByRole('heading', { name: 'Tableau de bord' })).toBeInTheDocument()
    expect(screen.getByText('Bonjour Léa Martin.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Utilisateurs' })).not.toBeInTheDocument()
  })

  it('donne le lien « Utilisateurs » à un manager (rôle lu côté backend)', async () => {
    backend.me = 'manager'
    auth.signInEmail.mockResolvedValue({ data: { user: KARIM } })
    renderApp('/login')
    await submit('karim@example.com', 'motdepasse')
    expect(await screen.findByRole('link', { name: 'Utilisateurs' })).toBeInTheDocument()
  })

  it("traite l'utilisateur en employé tant que GET /me n'existe pas (404)", async () => {
    backend.me = 'missing'
    auth.signInEmail.mockResolvedValue({ data: { user: KARIM } })
    renderApp('/login')
    await submit('karim@example.com', 'motdepasse')
    expect(await screen.findByRole('heading', { name: 'Tableau de bord' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Utilisateurs' })).not.toBeInTheDocument()
    expect(screen.getByText('Rôle : employé')).toBeInTheDocument()
  })
})

describe('pages protégées', () => {
  it('renvoie un visiteur non connecté vers la connexion', async () => {
    renderApp('/')
    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
  })

  it('restaure la session au chargement (cookie Neon Auth)', async () => {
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
    backend.me = 'manager'
    auth.getSession.mockResolvedValue({ data: { user: KARIM, session: {} } })
    renderApp('/users')
    expect(await screen.findByRole('heading', { name: 'Utilisateurs' })).toBeInTheDocument()
  })

  it('déconnecte via Neon Auth puis revient à la connexion', async () => {
    auth.getSession.mockResolvedValue({ data: { user: LEA, session: {} } })
    renderApp('/')
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: 'Se déconnecter' }))
    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
    expect(auth.signOut).toHaveBeenCalledTimes(1)
  })
})

describe('indicateur de connexion au backend', () => {
  it('indique que l\'API est connectée quand GET /api répond', async () => {
    renderApp('/login')
    expect(await screen.findByText('API : connectée')).toBeInTheDocument()
  })

  it("indique que l'API est injoignable quand le réseau échoue", async () => {
    backend.down = true
    renderApp('/login')
    expect(await screen.findByText('API : injoignable')).toBeInTheDocument()
  })
})
