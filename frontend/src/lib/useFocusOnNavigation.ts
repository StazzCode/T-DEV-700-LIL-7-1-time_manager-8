import { useEffect, useRef, type RefObject } from 'react'
import { useLocation } from 'react-router-dom'

/**
 * Dans une application monopage, changer de page laisse le focus sur le lien cliqué et rien n'est annoncé.
 * On place donc le focus sur le titre de la nouvelle page, ou sur le contenu tant que le titre charge.
 */
export function useFocusOnNavigation(main: RefObject<HTMLElement | null>): void {
  const { pathname } = useLocation()
  const previous = useRef(pathname)

  useEffect(() => {
    if (previous.current === pathname) return
    previous.current = pathname
    const title = main.current?.querySelector('h1')
    title?.setAttribute('tabindex', '-1')
    const target = title ?? main.current
    target?.focus()
  }, [main, pathname])
}
