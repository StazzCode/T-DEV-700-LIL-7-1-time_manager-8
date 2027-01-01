/** Place le focus sur le titre de la page, ou sur le contenu s'il n'a pas encore de titre. */
export function focusTitle(): void {
  const main = document.querySelector<HTMLElement>('main')
  const title = main?.querySelector<HTMLElement>('h1:not(dialog h1)')
  title?.setAttribute('tabindex', '-1')
  const target = title ?? main
  target?.focus()
}
