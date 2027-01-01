import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import { AuthContext } from '../auth/authContext'

/** Affiche une page comme la verrait Karim Benali, manager connecté. */
export function renderAsManager(page: ReactNode, { path = '/', url = path }: { path?: string; url?: string } = {}) {
  return render(
    <AuthContext.Provider
      value={{
        user: { id: 'karim', name: 'Karim Benali', email: 'karim@example.com' },
        role: 'manager',
        status: 'ready',
        login: vi.fn(),
        logout: vi.fn(),
        changePassword: vi.fn(),
      }}
    >
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path={path} element={page} />
          <Route path="*" element={<p>Autre page</p>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}
