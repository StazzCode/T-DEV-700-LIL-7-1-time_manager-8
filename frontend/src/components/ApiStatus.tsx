import { useEffect, useState } from 'react'
import { api } from '../api/client'

type State = 'checking' | 'up' | 'down'

const LABELS: Record<State, string> = {
  checking: 'vérification…',
  up: 'connectée',
  down: 'injoignable',
}

// PROVISOIRE : le backend n'a qu'une route, `GET /api` (« Hello World! »). Quand `GET /api/.../health`
// existera (le dossier projet le prévoit), on appellera celle-ci. Sert à voir d'un coup d'œil que
// navigateur → Vite/Caddy → backend est bien branché.
export function ApiStatus() {
  const [state, setState] = useState<State>('checking')

  useEffect(() => {
    let ignore = false
    api<string>('')
      .then(() => !ignore && setState('up'))
      .catch(() => !ignore && setState('down'))
    return () => {
      ignore = true
    }
  }, [])

  return (
    <output className="api-status" data-state={state}>
      API : {LABELS[state]}
    </output>
  )
}
