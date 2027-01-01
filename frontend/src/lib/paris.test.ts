import { describe, expect, it } from 'vitest'
import { addDays, formatFullDay, fromLocalInput, parisDay, toLocalInput, weekStart } from './paris'

describe('jours et heures de Paris', () => {
  it('rattache un instant au jour de Paris, pas au jour UTC (R-04)', () => {
    expect(parisDay('2027-01-04T23:30:00Z')).toBe('2027-01-05')
    expect(parisDay('2026-07-04T22:30:00Z')).toBe('2026-07-05')
  })

  it.each([
    ['hiver', '2027-01-04T09:00', '2027-01-04T08:00:00.000Z'],
    ['été', '2026-07-06T09:00', '2026-07-06T07:00:00.000Z'],
    ['jour du passage à l’heure d’hiver', '2026-10-25T09:00', '2026-10-25T08:00:00.000Z'],
    ['jour du passage à l’heure d’été', '2027-03-28T09:00', '2027-03-28T07:00:00.000Z'],
    ['juste avant le passage à l’heure d’été', '2027-03-28T01:30', '2027-03-28T00:30:00.000Z'],
  ])('convertit un champ datetime-local en UTC et inversement (%s)', (_, input, iso) => {
    expect(fromLocalInput(input)).toBe(iso)
    expect(toLocalInput(iso)).toBe(input)
  })

  it('trouve le lundi de la semaine, dimanche compris', () => {
    expect(weekStart('2027-01-03')).toBe('2026-12-28')
    expect(weekStart('2027-01-04')).toBe('2027-01-04')
  })

  it('ajoute des jours au-delà d’un changement d’heure', () => {
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26')
    expect(addDays('2027-01-01', -1)).toBe('2026-12-31')
  })

  it('écrit un jour en français', () => {
    expect(formatFullDay('2027-01-04')).toBe('lundi 4 janvier')
  })
})
