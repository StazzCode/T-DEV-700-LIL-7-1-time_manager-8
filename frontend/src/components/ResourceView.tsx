import { useEffect, useRef, type ReactNode } from 'react'
import { focusTitle } from '../lib/focusTitle'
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
  const focused = useRef<Element | null>(null)

  // Une ligne retirée emporte le bouton qui avait le focus : on le rend au titre, sans quoi il retombe en haut de page.
  useEffect(() => {
    if (!focused.current || focused.current.isConnected) return
    focused.current = null
    if (document.activeElement === document.body) focusTitle()
  })

  if (data !== null) {
    return (
      <div
        className="resource"
        aria-busy={loading}
        onFocus={(event) => {
          focused.current = event.target
        }}
      >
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
