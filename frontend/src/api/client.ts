import type { ProblemDetails } from './types'

// Le backend NestJS monte toutes ses routes sous `/api/v1` (app.setGlobalPrefix('api/v1') dans main.ts).
// C'est le seul endroit où ce préfixe est écrit : le client d'auth en dérive le sien.
export const API_BASE = '/api/v1'

export class ApiError extends Error {
  status: number
  problem: ProblemDetails | null
  /** Secondes à attendre avant de réessayer (en-tête Retry-After), si fourni. */
  retryAfter: number | null

  constructor(status: number, problem: ProblemDetails | null, retryAfter: number | null) {
    super(problem?.detail ?? problem?.message ?? problem?.title ?? `Erreur ${status}`)
    this.status = status
    this.problem = problem
    this.retryAfter = retryAfter
  }
}

interface Options {
  method?: string
  body?: unknown
}

let onUnauthorized: (() => void) | null = null

/** Appelé quand le backend répond 401 : la session (le cookie) n'est plus valable. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler
}

async function toApiError(res: Response): Promise<ApiError> {
  const problem = (await res.json().catch(() => null)) as ProblemDetails | null
  const retryAfter = Number(res.headers.get('Retry-After'))
  return new ApiError(res.status, problem, retryAfter > 0 ? retryAfter : null)
}

/**
 * Appelle l'API. Le cookie de session part avec la requête (même origine, `credentials` par défaut) :
 * on n'ajoute aucun en-tête d'authentification. Les routes qui répondent en texte brut
 * (comme `GET /api/v1`, « Hello World! ») renvoient une chaîne.
 */
export async function api<T = void>(path: string, { method = 'GET', body }: Options = {}): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: 'same-origin',
    headers: {
      Accept: 'application/json, text/plain',
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })

  if (res.status === 401) onUnauthorized?.()
  if (!res.ok) throw await toApiError(res)
  if (res.status === 204) return undefined as T
  const isJson = (res.headers.get('Content-Type') ?? '').includes('json')
  return (isJson ? await res.json() : await res.text()) as T
}
