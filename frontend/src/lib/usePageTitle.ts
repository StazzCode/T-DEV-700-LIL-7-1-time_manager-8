import { useEffect } from 'react'

// Le titre de l'onglet change à chaque page : c'est ce que les lecteurs d'écran annoncent à la navigation.
export function usePageTitle(title: string): void {
  useEffect(() => {
    document.title = `${title} · Time Manager`
  }, [title])
}
