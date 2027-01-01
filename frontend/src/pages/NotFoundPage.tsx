import { Link } from 'react-router-dom'
import { usePageTitle } from '../lib/usePageTitle'

export function NotFoundPage() {
  usePageTitle('Page introuvable')
  return (
    <div className="stack">
      <h1>Page introuvable</h1>
      <p>Cette adresse n'existe pas ou a été déplacée.</p>
      <Link to="/">Retour à l'accueil</Link>
    </div>
  )
}
