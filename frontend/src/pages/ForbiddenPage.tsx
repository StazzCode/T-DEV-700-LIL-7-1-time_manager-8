import { Link } from 'react-router-dom'
import { usePageTitle } from '../lib/usePageTitle'

export function ForbiddenPage() {
  usePageTitle('Accès refusé')
  return (
    <div className="stack">
      <h1>Accès refusé</h1>
      <p>Vous n'avez pas les droits pour consulter cette page.</p>
      <Link to="/">Retour à l'accueil</Link>
    </div>
  )
}
