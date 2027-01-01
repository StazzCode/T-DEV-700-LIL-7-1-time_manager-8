import { useState } from 'react'
import { listCorrections, requestCorrection } from '../api/corrections'
import { getHistory, type TimeEntry } from '../api/time-entries'
import { CorrectionDialog } from '../components/CorrectionDialog'
import { Pager } from '../components/Pager'
import { ResourceView } from '../components/ResourceView'
import { formatDay, formatMinutes, formatTime } from '../lib/duration'
import { usePageTitle } from '../lib/usePageTitle'
import { useResource } from '../lib/useResource'

const PAGE_SIZE = 20

// Historique de mes sessions, de la plus récente à la plus ancienne. Un pointage ne se modifie pas :
// on demande une correction, que le manager valide (R-11).
export function HistoryPage() {
  usePageTitle('Historique')
  const [page, setPage] = useState(1)
  const history = useResource(`history:${page}`, () => getHistory(page, PAGE_SIZE))
  // Facultatif : si cette requête échoue, l'historique reste utilisable et le serveur refusera un doublon (409).
  const pending = useResource('corrections:pending', () => listCorrections({ status: 'pending', pageSize: 100 }))
  const [editing, setEditing] = useState<TimeEntry | 'forgotten' | null>(null)
  const [message, setMessage] = useState('')

  const pendingIds = new Set(pending.data?.data.map((c) => c.timeEntryId))
  const entry = editing === 'forgotten' ? undefined : (editing ?? undefined)

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Historique</h1>
        <button type="button" className="btn btn--secondary" onClick={() => setEditing('forgotten')}>
          Signaler un oubli
        </button>
      </div>
      <output className="page-message">{message}</output>

      <ResourceView resource={history} label="l’historique">
        {({ data, meta }) => (
          <>
            {data.length === 0 ? (
              <p>Aucun pointage pour le moment.</p>
            ) : (
              <table className="table">
                <caption className="visually-hidden">
                  Mes sessions de travail, de la plus récente à la plus ancienne
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Jour</th>
                    <th scope="col">Arrivée</th>
                    <th scope="col">Sortie</th>
                    <th scope="col">Durée</th>
                    <th scope="col">Correction</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((item) => (
                    <tr key={item.id}>
                      <th scope="row">{formatDay(item.clockIn)}</th>
                      <td data-label="Arrivée">{formatTime(item.clockIn)}</td>
                      <td data-label="Sortie">{item.clockOut ? formatTime(item.clockOut) : 'en cours'}</td>
                      <td data-label="Durée">
                        <span>
                          {item.durationMinutes === null ? '—' : formatMinutes(item.durationMinutes)}
                          {item.suspicious && <span className="badge-check">À vérifier</span>}
                        </span>
                      </td>
                      <td data-label="Correction">
                        {pendingIds.has(item.id) && 'Demande en attente'}
                        {!pendingIds.has(item.id) && !item.clockOut && !item.suspicious && '—'}
                        {!pendingIds.has(item.id) && (item.clockOut || item.suspicious) && (
                          <button
                            type="button"
                            className="btn-link"
                            aria-label={`Corriger la session du ${formatDay(item.clockIn)}, ${formatTime(item.clockIn)}`}
                            onClick={() => setEditing(item)}
                          >
                            Corriger
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <Pager label="Pages de l’historique" {...meta} onChange={setPage} />
          </>
        )}
      </ResourceView>

      {editing && (
        <CorrectionDialog
          title={entry ? 'Demander une correction' : 'Signaler un pointage oublié'}
          intro="Votre manager validera la demande avant que vos heures changent."
          submitLabel="Envoyer la demande"
          initial={entry}
          onClose={() => setEditing(null)}
          onSubmit={async ({ clockIn, clockOut, reason }) => {
            await requestCorrection({
              ...(entry && { timeEntryId: entry.id }),
              requestedClockIn: clockIn,
              requestedClockOut: clockOut,
              reason,
            })
            setEditing(null)
            setMessage('Demande envoyée à votre manager.')
            pending.reload()
          }}
        />
      )}
    </div>
  )
}
