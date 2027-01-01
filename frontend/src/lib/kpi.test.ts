import { describe, expect, it } from 'vitest'
import { formatGap } from './duration'
import { alertText, punctualityRate } from './kpi'

describe('indicateurs', () => {
  it('calcule le taux de ponctualité, sans diviser par zéro', () => {
    expect(punctualityRate({ onTime: 4, worked: 5 })).toBe('80 %')
    expect(punctualityRate({ onTime: 0, worked: 0 })).toBe('—')
  })

  it('signe les écarts au contrat', () => {
    expect(formatGap(90)).toBe('+1 h 30')
    expect(formatGap(-45)).toBe('−0 h 45')
    expect(formatGap(0)).toBe('0 h 00')
  })

  it('explique chaque alerte du Code du travail', () => {
    expect(alertText({ rule: 'daily_max', period: '2027-01-04', minutes: 630 })).toBe(
      'lundi 4 janvier : 10 h 30 travaillées, le maximum est 10 h.',
    )
    expect(alertText({ rule: 'weekly_max', period: '2027-W01', minutes: 3000 })).toBe(
      'Semaine 1 : 50 h 00 travaillées, le maximum est 48 h.',
    )
    expect(alertText({ rule: 'daily_rest', period: '2027-01-05', minutes: 600 })).toContain('le minimum est 11 h')
  })
})
