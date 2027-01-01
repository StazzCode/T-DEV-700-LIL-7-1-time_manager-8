import { describe, expect, it } from 'vitest'
import { greeting } from './greeting'

// 2026-10-05 est un lundi.
const at = (day: number, hour: number) => new Date(2026, 9, 4 + day, hour)

describe('greeting', () => {
  it('adapte la phrase au jour et à l’heure', () => {
    expect(greeting(at(1, 9))).toMatch(/Lundi matin/)
    expect(greeting(at(5, 16))).toMatch(/Vendredi/)
    expect(greeting(at(6, 11))).toMatch(/week-end/)
    expect(greeting(at(0, 11))).toMatch(/week-end/)
    expect(greeting(at(2, 3))).toMatch(/repos/)
    expect(greeting(at(3, 20))).toMatch(/Bonsoir/)
  })
})
