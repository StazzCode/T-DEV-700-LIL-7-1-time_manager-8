import { usePageTitle } from '../lib/usePageTitle'

// Page provisoire : la liste, la recherche et l'ajout arrivent avec US-17 et US-18 (S2).
export function UsersPage() {
  usePageTitle('Utilisateurs')
  return (
    <div className="stack">
      <h1>Utilisateurs</h1>
    </div>
  )
}
