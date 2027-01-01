import { useState } from 'react'
import { ApiError } from '../api/client'

/** Lance une action serveur : bouton en attente, puis message lisible si elle échoue. */
export function useAction() {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  /** Renvoie vrai si l'action a réussi. */
  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setPending(true)
    setError('')
    try {
      await action()
      return true
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Action impossible, réessayez.')
      return false
    } finally {
      setPending(false)
    }
  }

  return { pending, error, run }
}
