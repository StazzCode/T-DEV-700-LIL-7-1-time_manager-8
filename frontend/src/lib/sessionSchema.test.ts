import { describe, expect, it } from 'vitest'
import { sessionSchema, toInstant } from './sessionSchema'

const check = (clockIn: string, clockOut: string, initial?: Parameters<typeof sessionSchema>[0]) =>
  sessionSchema(initial)
    .safeParse({ clockIn, clockOut, reason: 'Oubli' })
    .error?.issues.map((issue) => issue.message) ?? []

describe('toInstant', () => {
  it('garde les secondes d’une heure non modifiée', () => {
    expect(toInstant('2026-10-06T09:00', '2026-10-06T07:00:42.123Z')).toBe('2026-10-06T07:00:42.123Z')
    expect(toInstant('2026-10-06T09:01', '2026-10-06T07:00:42.123Z')).toBe('2026-10-06T07:01:00.000Z')
  })

  it('garde le bon « 02:30 » la nuit du passage à l’heure d’hiver', () => {
    expect(toInstant('2026-10-25T02:30', '2026-10-25T00:30:00Z')).toBe('2026-10-25T00:30:00Z')
    expect(toInstant('2026-10-25T02:30', '2026-10-25T01:30:00Z')).toBe('2026-10-25T01:30:00Z')
  })
})

describe('sessionSchema', () => {
  it('compare des instants : 02:50 puis 02:10 est possible la nuit de l’heure d’hiver', () => {
    const night = { clockIn: '2026-10-25T00:50:00Z', clockOut: '2026-10-25T01:10:00Z' }
    expect(check('2026-10-25T02:50', '2026-10-25T02:10', night)).toEqual([])
  })

  it.each([
    ['2026-10-06T18:00', '2026-10-06T09:00', 'La sortie doit être après l’arrivée.'],
    ['2026-10-06T09:00', '2026-10-07T09:01', 'Une session dure 24 h au maximum.'],
    ['2026-03-29T02:30', '2026-03-29T09:00', 'Cette heure n’existe pas ce jour-là.'],
    ['2099-01-01T09:00', '2099-01-01T12:00', 'La sortie ne peut pas être dans le futur.'],
  ])('refuse %s → %s', (clockIn, clockOut, message) => {
    expect(check(clockIn, clockOut)).toContain(message)
  })
})
