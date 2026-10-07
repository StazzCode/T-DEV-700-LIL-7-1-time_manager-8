import { authClient } from './authClient'

// Le backend ne connaît pas le mot de passe : il vérifie un JWT signé par Neon Auth.
// Ce JWT dure 15 minutes ; on le garde en mémoire (jamais dans localStorage) et on le
// renouvelle un peu avant son expiration.

const MARGIN_MS = 30_000

let cached: { value: string; expiresAt: number } | null = null
let pending: Promise<string | null> | null = null

function expiryOf(jwt: string): number {
  try {
    const payload = jwt.split('.')[1] ?? ''
    const json = atob(payload.replace(/-/g, '+').replace(/_/g, '/'))
    const { exp } = JSON.parse(json) as { exp?: number }
    return typeof exp === 'number' ? exp * 1000 : 0
  } catch {
    return 0
  }
}

export function clearToken(): void {
  cached = null
}

/** Renvoie le JWT courant, ou null si personne n'est connecté (ou si Neon Auth n'est pas configuré). */
export function getToken(): Promise<string | null> {
  if (!authClient) return Promise.resolve(null)
  if (cached && cached.expiresAt - MARGIN_MS > Date.now()) return Promise.resolve(cached.value)

  // Les appels simultanés partagent une seule requête vers Neon Auth.
  pending ??= authClient
    .token()
    .then(({ data, error }) => {
      if (error || !data?.token) {
        cached = null
        return null
      }
      cached = { value: data.token, expiresAt: expiryOf(data.token) }
      return data.token
    })
    .catch(() => null)
    .finally(() => {
      pending = null
    })
  return pending
}
