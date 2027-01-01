import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'

export interface Resource<T> {
  /** Dernières données reçues. Elles restent affichées pendant un rechargement. */
  data: T | null
  error: string | null
  loading: boolean
  reload: () => void
}

/**
 * Charge une donnée de l'API, et la recharge quand `key` change ou sur `reload()`.
 * `key` décrit la requête (par exemple « history:2 ») ; une réponse périmée est ignorée.
 */
export function useResource<T>(key: string, load: () => Promise<T>): Resource<T> {
  const [version, setVersion] = useState(0)
  const [state, setState] = useState<{ request: string; data: T | null; error: string | null }>({
    request: '',
    data: null,
    error: null,
  })
  const request = `${key}#${version}`

  const latestLoad = useRef(load)
  useEffect(() => {
    latestLoad.current = load
  })

  useEffect(() => {
    let ignore = false
    latestLoad
      .current()
      .then((data) => {
        if (!ignore) setState({ request, data, error: null })
      })
      .catch((error: unknown) => {
        const message = error instanceof ApiError ? error.message : 'Le service est injoignable.'
        if (!ignore) setState({ request, data: null, error: message })
      })
    return () => {
      ignore = true
    }
  }, [request])

  const reload = useCallback(() => setVersion((v) => v + 1), [])
  return { data: state.data, error: state.error, loading: state.request !== request, reload }
}
