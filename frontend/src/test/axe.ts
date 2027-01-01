import axe from 'axe-core'
import { expect } from 'vitest'

/**
 * Cherche les défauts d'accessibilité détectables sans navigateur : noms, rôles, étiquettes, titres.
 * jsdom ne calcule pas les couleurs : les contrastes se vérifient dans un vrai navigateur.
 */
export async function expectAccessible(container: Element = document.body) {
  const { violations } = await axe.run(container, {
    rules: { 'color-contrast': { enabled: false } },
  })
  expect(violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.html).join(' ')}`)).toEqual([])
}
