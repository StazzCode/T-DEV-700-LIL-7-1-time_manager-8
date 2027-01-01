// Où poser les pupilles pour que le regard pointe vers (targetX, targetY), vu depuis le centre
// des yeux (eyeX, eyeY). `travelX` / `travelY` = déplacement maximal autorisé (px) pour que la
// pupille reste dans le blanc de l'œil. Près du personnage le regard est « plein », et il se
// relâche progressivement quand le curseur est très loin (rien de plus à voir).
export function gazeOffset(
  eyeX: number,
  eyeY: number,
  targetX: number,
  targetY: number,
  travelX: number,
  travelY: number,
): { x: number; y: number } {
  const dx = targetX - eyeX
  const dy = targetY - eyeY
  const distance = Math.hypot(dx, dy)
  if (distance === 0) return { x: 0, y: 0 }
  const strength = Math.min(1, distance / 160)
  return { x: (dx / distance) * strength * travelX, y: (dy / distance) * strength * travelY }
}
