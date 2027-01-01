import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router-dom'
import { focusTitle } from './focusTitle'

/**
 * Dans une application monopage, changer de page laisse le focus sur le lien cliqué et rien n'est annoncé.
 * On place donc le focus sur le titre de la nouvelle page, ou sur le contenu tant que le titre charge.
 */
export function useFocusOnNavigation(): void {
  const { pathname } = useLocation()
  const previous = useRef(pathname)

  useEffect(() => {
    if (previous.current === pathname) return
    previous.current = pathname
    focusTitle()
  }, [pathname])
}
