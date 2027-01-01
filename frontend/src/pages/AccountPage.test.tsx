import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, AuthError, type AuthValue } from '../auth/authContext'
import { AccountPage } from './AccountPage'

const changePassword = vi.fn<AuthValue['changePassword']>()

async function submit(current: string, next: string) {
  render(
    <AuthContext.Provider
      value={{
        user: { id: 'u1', name: 'Léa Moreau', email: 'lea@example.com' },
        role: 'employee',
        status: 'ready',
        login: vi.fn(),
        logout: vi.fn(),
        changePassword,
      }}
    >
      <AccountPage />
    </AuthContext.Provider>,
  )
  const user = userEvent.setup()
  await user.type(screen.getByLabelText('Mot de passe actuel'), current)
  await user.type(screen.getByLabelText('Nouveau mot de passe'), next)
  await user.click(screen.getByRole('button', { name: 'Changer le mot de passe' }))
}

beforeEach(() => {
  changePassword.mockReset()
})

describe('AccountPage', () => {
  it('change le mot de passe, confirme et vide le formulaire', async () => {
    changePassword.mockResolvedValue()
    await submit('ancien-mdp', 'nouveau-mdp')
    expect(await screen.findByText(/Mot de passe changé/)).toBeInTheDocument()
    expect(changePassword).toHaveBeenCalledWith('ancien-mdp', 'nouveau-mdp')
    expect(screen.getByLabelText('Nouveau mot de passe')).toHaveValue('')
  })

  it('refuse un mot de passe trop court sans appeler le serveur', async () => {
    await submit('ancien-mdp', 'court')
    expect(await screen.findByText('Choisissez au moins 8 caractères.')).toBeInTheDocument()
    expect(changePassword).not.toHaveBeenCalled()
  })

  it.each([
    [400, 'Le mot de passe actuel est incorrect.'],
    [429, 'Trop de tentatives.'],
    [503, 'n’a pas pu être changé'],
  ])('explique une erreur %i', async (status, message) => {
    changePassword.mockRejectedValue(new AuthError(status, 'x'))
    await submit('ancien-mdp', 'nouveau-mdp')
    expect(await screen.findByRole('alert')).toHaveTextContent(message)
  })
})
