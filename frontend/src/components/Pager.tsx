import { useEffect } from 'react'

interface Props {
  label: string
  page: number
  pageSize: number
  total: number
  onChange: (page: number) => void
}

export function Pager({ label, page, pageSize, total, onChange }: Props) {
  const lastPage = Math.max(1, Math.ceil(total / pageSize))
  // La dernière ligne d'une page peut disparaître : on recule au lieu d'afficher une page vide.
  useEffect(() => {
    if (page > lastPage) onChange(lastPage)
  }, [page, lastPage, onChange])

  if (lastPage === 1 && page === 1) return null
  return (
    <nav className="pager" aria-label={label}>
      <button type="button" className="btn btn--secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>
        Précédent
      </button>
      <span aria-live="polite">
        Page {page} sur {lastPage}
      </span>
      <button
        type="button"
        className="btn btn--secondary"
        disabled={page >= lastPage}
        onClick={() => onChange(page + 1)}
      >
        Suivant
      </button>
    </nav>
  )
}
