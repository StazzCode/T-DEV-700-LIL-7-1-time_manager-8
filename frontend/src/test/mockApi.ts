import { vi } from 'vitest'
import type { Page, UserSummary } from '../api/types'

export interface Call {
  method: string
  /** Chemin sans le préfixe « /api/v1 », avec sa query. */
  url: string
  body: unknown
}

type Reply = unknown | ((call: Call) => unknown)

export class Refusal {
  status: number
  message: string
  constructor(status: number, message: string) {
    this.status = status
    this.message = message
  }
}

/**
 * Faux backend au niveau de `fetch` : les tests vérifient aussi les chemins et les corps envoyés.
 * Les clés sont « MÉTHODE /chemin » sans query. Une réponse `Refusal` devient une erreur de l'API.
 */
export function mockApi(routes: Record<string, Reply>): Call[] {
  const calls: Call[] = []
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>((input, init) => {
      const url = String(input).replace('/api/v1', '')
      const method = init?.method ?? 'GET'
      const call = { method, url, body: init?.body ? (JSON.parse(String(init.body)) as unknown) : undefined }
      calls.push(call)
      const key = `${method} ${url.split('?')[0]}`
      const route = key in routes ? routes[key] : new Refusal(404, `Cannot ${key}`)
      const reply: unknown = typeof route === 'function' ? (route as (call: Call) => unknown)(call) : route
      if (reply === undefined) return Promise.resolve(new Response(null, { status: 204 }))
      const refused = reply instanceof Refusal
      return Promise.resolve(
        new Response(JSON.stringify(refused ? { statusCode: reply.status, message: reply.message } : reply), {
          status: refused ? reply.status : 200,
          headers: { 'Content-Type': 'application/json' },
        }),
      )
    }),
  )
  return calls
}

export const pageOf = <T>(data: T[], total = data.length): Page<T> => ({
  data,
  meta: { page: 1, pageSize: 20, total },
})

export const person = (firstName: string, lastName: string, role: UserSummary['role'] = 'employee'): UserSummary => ({
  id: firstName.toLowerCase(),
  email: `${firstName.toLowerCase()}@example.com`,
  firstName,
  lastName,
  role,
})
