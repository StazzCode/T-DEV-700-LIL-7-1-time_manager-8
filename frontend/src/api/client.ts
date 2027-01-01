import type { ApiProblem } from './types'

// Le backend NestJS monte toutes ses routes sous `/api/v1` (app.setGlobalPrefix('api/v1') dans main.ts).
// C'est le seul endroit où ce préfixe est écrit : le client d'auth en dérive le sien.
export const API_BASE = '/api/v1'

function readableMessage(status: number, problem: ApiProblem | null): string {
  // « Cannot GET /… » : réponse par défaut de NestJS quand la route n'existe pas.
  const message = problem?.message
  if (typeof message === 'string' && status < 500 && !message.startsWith('Cannot ')) return message
  if (status === 400) return 'Certaines valeurs sont invalides. Vérifiez votre saisie.'
  return 'Le service ne répond pas correctement. Réessayez dans un instant.'
}

export class ApiError extends Error {
  status: number
  problem: ApiProblem | null
  /** Secondes à attendre avant de réessayer (en-tête Retry-After), si fourni. */
  retryAfter: number | null

  constructor(status: number, problem: ApiProblem | null, retryAfter: number | null) {
    super(readableMessage(status, problem))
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
  const problem = (await res.json().catch(() => null)) as ApiProblem | null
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

/** Construit « ?a=1&b=2 » en laissant de côté les valeurs vides. */
export function query(params: Record<string, string | number | undefined | null>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null && value !== '') search.set(key, String(value))
  }
  const text = search.toString()
  return text && `?${text}`
}
