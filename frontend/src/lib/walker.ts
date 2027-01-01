// Mouvement du personnage de la page de connexion, séparé du dessin pour pouvoir le tester.
// Le personnage marche vers une cible (le curseur) avec une vitesse plafonnée et un démarrage/arrêt
// progressifs. La « phase » avance avec la distance parcourue : les jambes bougent au rythme réel
// des pas, et s'arrêtent d'elles-mêmes quand il s'arrête.

export interface WalkerState {
  x: number // position horizontale (px)
  v: number // vitesse lissée (px/s, signée)
  phase: number // avancement du cycle de marche (radians)
}

export const MAX_SPEED = 280 // px/s
const ARRIVE_RADIUS = 14 // en dessous, il s'arrête : inutile de trembler autour du curseur
const STEP_LENGTH = 0.07 // radians de cycle par pixel parcouru

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value))

export function stepWalker(state: WalkerState, targetX: number, dt: number): WalkerState {
  const delta = targetX - state.x
  const wanted = Math.abs(delta) < ARRIVE_RADIUS ? 0 : clamp(delta * 2.4, -MAX_SPEED, MAX_SPEED)
  const v = state.v + (wanted - state.v) * (1 - Math.exp(-dt * 8))
  return { x: state.x + v * dt, v, phase: state.phase + Math.abs(v) * dt * STEP_LENGTH }
}

/** 0 à l'arrêt, 1 en pleine marche : sert à moduler l'amplitude des jambes et des bras. */
export function gaitAmount(v: number): number {
  return clamp(Math.abs(v) / 140, 0, 1)
}
