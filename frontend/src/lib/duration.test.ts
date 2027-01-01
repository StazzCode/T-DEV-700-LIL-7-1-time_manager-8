import { describe, expect, it } from 'vitest'
import { formatElapsed, formatMinutes } from './duration'

describe('formatMinutes', () => {
  it('écrit les heures et les minutes sur deux chiffres', () => {
    expect(formatMinutes(450)).toBe('7 h 30')
    expect(formatMinutes(65)).toBe('1 h 05')
    expect(formatMinutes(0)).toBe('0 h 00')
  })

  it('ne renvoie jamais une durée négative', () => {
    expect(formatMinutes(-12)).toBe('0 h 00')
  })
})

describe('formatElapsed', () => {
  it('affiche heures, minutes et secondes', () => {
    expect(formatElapsed((2 * 3600 + 5 * 60 + 9) * 1000)).toBe('02:05:09')
    expect(formatElapsed(0)).toBe('00:00:00')
  })
})
