import { describe, expect, it } from 'vitest'
import { gazeOffset } from './gaze'
import { gaitAmount, MAX_SPEED, stepWalker, type WalkerState } from './walker'

function simulate(start: WalkerState, target: number, seconds: number) {
  let state = start
  let fastest = 0
  for (let i = 0; i < seconds * 60; i++) {
    state = stepWalker(state, target, 1 / 60)
    fastest = Math.max(fastest, Math.abs(state.v))
  }
  return { state, fastest }
}

describe('stepWalker', () => {
  it('rejoint la cible sans dépasser la vitesse maximale, puis s’arrête', () => {
    const { state, fastest } = simulate({ x: 0, v: 0, phase: 0 }, 400, 10)
    expect(Math.abs(state.x - 400)).toBeLessThan(15)
    expect(Math.abs(state.v)).toBeLessThan(5)
    expect(fastest).toBeLessThanOrEqual(MAX_SPEED)
  })

  it('marche aussi vers la gauche', () => {
    const { state } = simulate({ x: 500, v: 0, phase: 0 }, 100, 10)
    expect(state.x).toBeLessThan(120)
  })

  it('ne fait pas avancer les pas quand il est déjà arrivé', () => {
    const { state } = simulate({ x: 200, v: 0, phase: 0 }, 205, 2)
    expect(state.phase).toBe(0)
  })

  it('module l’amplitude de marche selon la vitesse', () => {
    expect(gaitAmount(0)).toBe(0)
    expect(gaitAmount(-MAX_SPEED)).toBe(1)
    expect(gaitAmount(70)).toBeCloseTo(0.5)
  })
})

describe('gazeOffset', () => {
  it('regarde vers la cible sans sortir de l’œil', () => {
    const { x, y } = gazeOffset(100, 100, 1000, 100, 12, 15)
    expect(x).toBeCloseTo(12)
    expect(y).toBeCloseTo(0)
  })

  it('reste centré si le curseur est pile dessus', () => {
    expect(gazeOffset(10, 10, 10, 10, 12, 15)).toEqual({ x: 0, y: 0 })
  })

  it('relâche le regard quand le curseur est très proche', () => {
    expect(Math.abs(gazeOffset(0, 0, 8, 0, 12, 15).x)).toBeLessThan(1)
  })
})
