import { useEffect, useState } from 'react'
import { getHistory, type HistoryPage as HistoryData } from '../api/time-entries'
import { formatDay, formatMinutes, formatTime } from '../lib/duration'
import { usePageTitle } from '../lib/usePageTitle'

const PAGE_SIZE = 20

// Historique de mes sessions, du plus récent au plus ancien, page par page (GET /me/time-entries).
export function HistoryPage() {
  usePageTitle('Historique')
  const [page, setPage] = useState(1)
  const [result, setResult] = useState<HistoryData | null>(null)
  const [failed, setFailed] = useState(false)

  // Chaque changement de page relance la requête ; une réponse périmée est ignorée.
  useEffect(() => {
    let ignore = false
    getHistory(page, PAGE_SIZE)
      .then((next) => {
        if (ignore) return
        setResult(next)
        setFailed(false)
      })
      .catch(() => !ignore && setFailed(true))
    return () => {
      ignore = true
    }
  }, [page])

  if (failed) {
    return (
      <p role="alert" className="alert">
        Impossible de charger l’historique.
      </p>
    )
  }
  if (!result) return <output>Chargement de l’historique…</output>

  const { data, meta } = result
  const lastPage = Math.max(1, Math.ceil(meta.total / PAGE_SIZE))

  return (
    <div className="stack">
      <h1>Historique</h1>
      {data.length === 0 ? (
        <p>Aucun pointage pour le moment.</p>
      ) : (
        <table className="history-table">
          <caption className="visually-hidden">
            Mes sessions de travail, de la plus récente à la plus ancienne
          </caption>
          <thead>
            <tr>
              <th scope="col">Jour</th>
              <th scope="col">Arrivée</th>
              <th scope="col">Sortie</th>
              <th scope="col">Durée</th>
            </tr>
          </thead>
          <tbody>
            {data.map((entry) => (
              <tr key={entry.id}>
                <td>{formatDay(entry.clockIn)}</td>
                <td>{formatTime(entry.clockIn)}</td>
                <td>{entry.clockOut ? formatTime(entry.clockOut) : 'en cours'}</td>
                <td>
                  {entry.durationMinutes === null ? '—' : formatMinutes(entry.durationMinutes)}
                  {entry.suspicious && (
                    <>
                      {' '}
                      <span className="badge-check">À vérifier</span>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <nav className="history-pager" aria-label="Pages de l’historique">
        <button
          type="button"
          className="btn btn--secondary"
          disabled={page <= 1}
          onClick={() => setPage((p) => p - 1)}
        >
          Précédent
        </button>
        <span>
          Page {page} sur {lastPage}
        </span>
        <button
          type="button"
          className="btn btn--secondary"
          disabled={page >= lastPage}
          onClick={() => setPage((p) => p + 1)}
        >
          Suivant
        </button>
      </nav>
    </div>
  )
}
