import { useSyncExternalStore } from 'react'

/** Suit une media query. Sans `matchMedia` (tests), rend `fallback`. */
export function useMediaQuery(query: string, fallback: boolean): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia?.(query)
      list?.addEventListener('change', notify)
      return () => list?.removeEventListener('change', notify)
    },
    () => window.matchMedia?.(query).matches ?? fallback,
  )
}
