import { clearToken, getToken } from '../auth/token'
import type { ProblemDetails } from './types'

// Le backend NestJS monte ses routes sous `/api` (app.setGlobalPrefix('api') dans main.ts).
// Le dossier projet parle de `/api/v1` : à aligner avec Youssef. Ce préfixe est le seul endroit à changer.
export const API_BASE = '/api'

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

/** Appelé quand le backend refuse même un token tout neuf : la session n'est plus valable. */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  onUnauthorized = handler
}

function send(path: string, { method = 'GET', body }: Options, token: string | null): Promise<Response> {
  return fetch(`${API_BASE}${path}`, {
    method,
    headers: {
      Accept: 'application/json, text/plain',
      ...(body !== undefined && { 'Content-Type': 'application/json' }),
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
}

async function toApiError(res: Response): Promise<ApiError> {
  const problem = (await res.json().catch(() => null)) as ProblemDetails | null
  const retryAfter = Number(res.headers.get('Retry-After'))
  return new ApiError(res.status, problem, retryAfter > 0 ? retryAfter : null)
}

/**
 * Appelle l'API avec le JWT Neon Auth. Sur un 401, redemande un token neuf et rejoue la requête une fois.
 * Les routes qui répondent en texte brut (comme `GET /api` aujourd'hui) renvoient une chaîne.
 */
export async function api<T = void>(path: string, options: Options = {}): Promise<T> {
  let res = await send(path, options, await getToken())

  if (res.status === 401) {
    clearToken()
    const fresh = await getToken()
    if (fresh) res = await send(path, options, fresh)
    if (res.status === 401 && fresh) onUnauthorized?.()
  }

  if (!res.ok) throw await toApiError(res)
  if (res.status === 204) return undefined as T
  const isJson = (res.headers.get('Content-Type') ?? '').includes('json')
  return (isJson ? await res.json() : await res.text()) as T
}
