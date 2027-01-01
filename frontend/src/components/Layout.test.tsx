import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext } from '../auth/authContext'
import type { RoleName } from '../api/types'
import { mockApi } from '../test/mockApi'
import { expectAccessible } from '../test/axe'
import { Layout } from './Layout'

const logout = vi.fn(() => Promise.resolve())

function renderLayout(role: RoleName = 'employee') {
  render(
    <AuthContext.Provider
      value={{
        user: { id: 'u1', name: 'Léa Moreau', email: 'lea@example.com' },
        role,
        status: 'ready',
        login: vi.fn(),
        logout,
        changePassword: vi.fn(),
      }}
    >
      <MemoryRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route path="/" element={<h1>Accueil</h1>} />
            <Route path="/history" element={<h1>Historique des pointages</h1>} />
            <Route path="/corrections" element={<p>Chargement</p>} />
            <Route path="/login" element={<h1>Connexion</h1>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

function setNarrow() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  )
}

beforeEach(() => {
  mockApi({ 'GET ': 'Hello World!' })
  // jsdom ne connaît pas les popovers.
  HTMLElement.prototype.hidePopover = vi.fn()
})

afterEach(() => {
  logout.mockClear()
  vi.unstubAllGlobals()
})

describe('Layout', () => {
  it('réserve les liens de gestion aux managers', () => {
    renderLayout()
    const nav = screen.getByRole('navigation', { name: 'Navigation principale' })
    expect(within(nav).getAllByRole('link')).toHaveLength(3)
    expect(within(nav).queryByRole('link', { name: 'Équipes' })).not.toBeInTheDocument()
  })

  it('montre sept liens à un manager', () => {
    renderLayout('manager')
    expect(within(screen.getByRole('navigation')).getAllByRole('link')).toHaveLength(7)
  })

  it('ne prend pas le focus au chargement, puis le place sur le titre de chaque nouvelle page', async () => {
    renderLayout()
    expect(document.body).toHaveFocus()
    await userEvent.setup().click(screen.getByRole('link', { name: 'Historique' }))
    expect(screen.getByRole('heading', { name: 'Historique des pointages' })).toHaveFocus()
  })

  it('place le focus sur le contenu quand le titre n’est pas encore là', async () => {
    renderLayout()
    await userEvent.setup().click(screen.getByRole('link', { name: 'Mes demandes' }))
    expect(screen.getByRole('main')).toHaveFocus()
  })

  it('range les liens, le compte et la déconnexion dans un menu sur petit écran', async () => {
    setNarrow()
    renderLayout()
    const menu = document.getElementById('menu')!
    expect(screen.getByRole('button', { name: 'Menu' })).toHaveAttribute('popovertarget', 'menu')
    expect(menu).toHaveAttribute('popover', 'auto')
    expect(within(menu).getByText('Léa Moreau')).toBeInTheDocument()

    vi.mocked(HTMLElement.prototype.hidePopover).mockClear()
    await userEvent.setup().click(within(menu).getByText('Historique'))
    expect(HTMLElement.prototype.hidePopover).toHaveBeenCalled()
  })

  it('ferme aussi le menu sur le lien de la page déjà ouverte', async () => {
    setNarrow()
    renderLayout()
    await userEvent.setup().click(within(document.getElementById('menu')!).getByText('Tableau de bord'))
    expect(HTMLElement.prototype.hidePopover).toHaveBeenCalled()
  })

  it('déconnecte puis revient à la connexion', async () => {
    renderLayout()
    await userEvent.setup().click(screen.getByRole('button', { name: 'Se déconnecter' }))
    expect(logout).toHaveBeenCalledOnce()
    expect(await screen.findByRole('heading', { name: 'Connexion' })).toBeInTheDocument()
  })

  it('n’a pas de défaut d’accessibilité détectable', async () => {
    renderLayout('manager')
    await expectAccessible()
  })
})
