import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, api, setUnauthorizedHandler } from './client'

const text = (body: string, status = 200) =>
  new Response(body, { status, headers: { 'Content-Type': 'text/html; charset=utf-8' } })
const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } })

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})

afterEach(() => {
  setUnauthorizedHandler(null)
  vi.unstubAllGlobals()
})

describe('api()', () => {
  it('appelle /api/v1 en laissant partir le cookie de session, sans en-tête Authorization', async () => {
    fetchMock.mockResolvedValue(json({ id: 'u1' }))

    await expect(api('/me/time-entries')).resolves.toEqual({ id: 'u1' })

    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/v1/me/time-entries')
    const init = fetchMock.mock.calls[0]?.[1]
    expect(init?.credentials).toBe('same-origin')
    expect(new Headers(init?.headers).get('Authorization')).toBeNull()
  })

  it('renvoie une chaîne quand le backend répond en texte (GET /api/v1)', async () => {
    fetchMock.mockResolvedValue(text('Hello World!'))

    await expect(api<string>('')).resolves.toBe('Hello World!')
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/v1')
  })

  it("prévient l'appli sur un 401 (session expirée) et lève une erreur, sans rejouer la requête", async () => {
    const onUnauthorized = vi.fn()
    setUnauthorizedHandler(onUnauthorized)
    fetchMock.mockResolvedValue(json({ message: 'Unauthorized' }, 401))

    await expect(api('/time-entries/current')).rejects.toMatchObject({ status: 401 })
    expect(onUnauthorized).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it("expose le statut et le délai Retry-After d'une erreur", async () => {
    fetchMock.mockResolvedValue(
      json({ message: 'Trop de tentatives', statusCode: 429 }, 429, { 'Retry-After': '900' }),
    )

    const error = await api('/x').catch((e: unknown) => e)
    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 429, retryAfter: 900, message: 'Trop de tentatives' })
  })

  it.each([
    [400, { message: ['firstName should not be empty'] }, /valeurs sont invalides/],
    [500, { message: 'Internal server error' }, /ne répond pas correctement/],
    [404, { message: 'Cannot GET /api/v1/x' }, /ne répond pas correctement/],
    [502, null, /ne répond pas correctement/],
  ])("n'affiche jamais un message technique (%i)", async (status, body, expected) => {
    fetchMock.mockResolvedValue(json(body, status))
    await expect(api('/x')).rejects.toThrow(expected)
  })

  it('envoie le corps en JSON et accepte une réponse sans contenu (204)', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

    await expect(api('/time-entries/clock-in', { method: 'POST', body: { a: 1 } })).resolves.toBeUndefined()
    const init = fetchMock.mock.calls[0]?.[1]
    expect(init?.method).toBe('POST')
    expect(init?.body).toBe('{"a":1}')
    expect(new Headers(init?.headers).get('Content-Type')).toBe('application/json')
  })
})
