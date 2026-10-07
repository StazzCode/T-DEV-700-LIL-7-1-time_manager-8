import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { clearToken } from '../auth/token'
import { ApiError, api, setUnauthorizedHandler } from './client'

const tokenMock = vi.hoisted(() => vi.fn())
vi.mock('../auth/authClient', () => ({ authClient: { token: tokenMock } }))

// Un JWT factice : seule la date d'expiration (claim `exp`) est lue par le client.
function jwt(label: string, expiresInSeconds = 900): string {
  const exp = Math.floor(Date.now() / 1000) + expiresInSeconds
  return `h.${btoa(JSON.stringify({ exp, label }))}.s`
}

const text = (body: string, status = 200) =>
  new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } })
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

const fetchMock = vi.fn<typeof fetch>()

function authorizationOfCall(n: number): string | null {
  const init = fetchMock.mock.calls[n]?.[1]
  return new Headers(init?.headers).get('Authorization')
}

beforeEach(() => {
  clearToken()
  tokenMock.mockReset()
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  setUnauthorizedHandler(null)
  vi.unstubAllGlobals()
})

describe('api()', () => {
  it('appelle /api et envoie le JWT dans Authorization', async () => {
    const token = jwt('a')
    tokenMock.mockResolvedValue({ data: { token } })
    fetchMock.mockResolvedValue(json({ role: 'manager' }))

    await expect(api('/me')).resolves.toEqual({ role: 'manager' })

    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/me')
    expect(authorizationOfCall(0)).toBe(`Bearer ${token}`)
  })

  it('renvoie une chaîne quand le backend répond en texte (GET /api)', async () => {
    tokenMock.mockResolvedValue({ error: { message: 'pas de session' } })
    fetchMock.mockResolvedValue(text('Hello World!'))

    await expect(api<string>('')).resolves.toBe('Hello World!')
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api')
  })

  it("n'envoie pas d'en-tête Authorization quand personne n'est connecté", async () => {
    tokenMock.mockResolvedValue({ error: { message: 'pas de session' } })
    fetchMock.mockResolvedValue(text('ok'))

    await api('')
    expect(authorizationOfCall(0)).toBeNull()
  })

  it('réutilise le token tant qu\'il est valide', async () => {
    tokenMock.mockResolvedValue({ data: { token: jwt('a') } })
    fetchMock.mockImplementation(() => Promise.resolve(text('ok')))

    await api('')
    await api('')
    expect(tokenMock).toHaveBeenCalledTimes(1)
  })

  it('redemande un token quand il va expirer', async () => {
    tokenMock.mockResolvedValue({ data: { token: jwt('a', 10) } }) // expire dans 10 s : sous la marge de 30 s
    fetchMock.mockImplementation(() => Promise.resolve(text('ok')))

    await api('')
    await api('')
    expect(tokenMock).toHaveBeenCalledTimes(2)
  })

  it('sur un 401, prend un token neuf et rejoue la requête une fois', async () => {
    const stale = jwt('stale')
    const fresh = jwt('fresh')
    tokenMock.mockResolvedValueOnce({ data: { token: stale } }).mockResolvedValueOnce({ data: { token: fresh } })
    fetchMock.mockResolvedValueOnce(json({ message: 'Unauthorized' }, 401)).mockResolvedValueOnce(json({ ok: true }))

    await expect(api('/me')).resolves.toEqual({ ok: true })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(authorizationOfCall(1)).toBe(`Bearer ${fresh}`)
  })

  it('prévient l\'appli quand le backend refuse même un token neuf', async () => {
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    tokenMock.mockImplementation(() => Promise.resolve({ data: { token: jwt('x') } }))
    fetchMock.mockImplementation(() => Promise.resolve(json({ message: 'Unauthorized' }, 401)))

    await expect(api('/me')).rejects.toMatchObject({ status: 401 })
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
  })

  it('ne boucle pas sur un 401 sans session', async () => {
    tokenMock.mockResolvedValue({ error: { message: 'pas de session' } })
    fetchMock.mockImplementation(() => Promise.resolve(json({ message: 'Unauthorized' }, 401)))

    await expect(api('/me')).rejects.toMatchObject({ status: 401 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("expose le statut et le délai Retry-After d'une erreur", async () => {
    tokenMock.mockResolvedValue({ error: { message: 'pas de session' } })
    fetchMock.mockResolvedValue(json({ title: 'Trop de tentatives', status: 429 }, 429, { 'Retry-After': '900' }))

    const error = await api('/x').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 429, retryAfter: 900, message: 'Trop de tentatives' })
  })

  it('envoie le corps en JSON', async () => {
    tokenMock.mockResolvedValue({ error: { message: 'pas de session' } })
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

    await expect(api('/time-entries/clock-in', { method: 'POST', body: { a: 1 } })).resolves.toBeUndefined()
    const init = fetchMock.mock.calls[0]?.[1]
    expect(init?.method).toBe('POST')
    expect(init?.body).toBe('{"a":1}')
    expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json')
  })
})
