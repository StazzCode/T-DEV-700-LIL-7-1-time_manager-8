import type { ReactNode } from 'react'
import type { Resource } from '../lib/useResource'

interface Props<T> {
  resource: Resource<T>
  /** Ce qui est chargé, avec son article : « l’historique ». */
  label: string
  children: (data: T) => ReactNode
}

/** Chargement, erreur avec nouvel essai, puis contenu. Un rechargement garde l'ancien contenu, estompé. */
export function ResourceView<T>({ resource, label, children }: Props<T>) {
  const { data, error, loading, reload } = resource
  if (data !== null) {
    return (
      <div className="resource" aria-busy={loading}>
        {children(data)}
      </div>
    )
  }
  if (error && !loading) {
    return (
      <div role="alert" className="alert">
        <p>
          Impossible de charger {label}. {error}
        </p>
        <button type="button" className="btn btn--secondary" onClick={reload}>
          Réessayer
        </button>
      </div>
    )
  }
  return <output>Chargement de {label}…</output>
}
