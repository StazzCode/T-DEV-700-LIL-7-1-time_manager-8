import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  createEntry,
  listTeamEntries,
  updateEntry,
  verifyEntry,
  type EntryFilters,
  type TeamEntry,
} from '../api/time-entries'
import { formatDay, formatMinutes, formatRange, formatTime } from '../lib/duration'
import { fullName } from '../lib/person'
import { useResource } from '../lib/useResource'
import { ConfirmDialog } from './ConfirmDialog'
import { CorrectionDialog } from './CorrectionDialog'
import { Pager } from './Pager'
import { ResourceView } from './ResourceView'

const PAGE_SIZE = 20

interface Props {
  filters: Omit<EntryFilters, 'page' | 'pageSize'>
  /** Masque la colonne « Personne » quand le tableau ne concerne qu'un employé. */
  singlePerson?: boolean
  onChange?: () => void
}

type Editing = { kind: 'edit' | 'verify'; entry: TeamEntry } | { kind: 'create'; userId: string }

/**
 * Pointages des équipes du manager : corriger, confirmer une session de plus de 12 h, saisir un oubli.
 * À remonter avec une `key` différente quand les filtres changent, pour repartir de la première page.
 */
export function TeamEntries({ filters, singlePerson = false, onChange }: Props) {
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [message, setMessage] = useState('')
  const resource = useResource(`team-entries:${JSON.stringify(filters)}:${page}`, () =>
    listTeamEntries({ ...filters, page, pageSize: PAGE_SIZE }),
  )

  const close = () => setEditing(null)
  function done(text: string) {
    close()
    setMessage(text)
    resource.reload()
    onChange?.()
  }

  const { userId } = filters
  return (
    <>
      {singlePerson && userId && (
        <div>
          <button
            type="button"
            className="btn btn--secondary"
            onClick={() => setEditing({ kind: 'create', userId })}
          >
            Ajouter un pointage
          </button>
        </div>
      )}
      <output className="page-message">{message}</output>
      <ResourceView resource={resource} label="les pointages">
        {({ data, meta }) => (
          <>
            {data.length === 0 ? (
              <p>Aucun pointage pour ces critères.</p>
            ) : (
              <table className="table">
                <caption className="visually-hidden">Pointages, du plus récent au plus ancien</caption>
                <thead>
                  <tr>
                    <th scope="col">Jour</th>
                    {!singlePerson && <th scope="col">Personne</th>}
                    <th scope="col">Arrivée</th>
                    <th scope="col">Sortie</th>
                    <th scope="col">Durée</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((entry) => {
                    const who = `${fullName(entry.user)}, ${formatDay(entry.clockIn)} à ${formatTime(entry.clockIn)}`
                    return (
                      <tr key={entry.id}>
                        <th scope="row">{formatDay(entry.clockIn)}</th>
                        {!singlePerson && (
                          <td data-label="Personne">
                            <Link to={`/members/${entry.user.id}`}>{fullName(entry.user)}</Link>
                          </td>
                        )}
                        <td data-label="Arrivée">{formatTime(entry.clockIn)}</td>
                        <td data-label="Sortie">{entry.clockOut ? formatTime(entry.clockOut) : 'en cours'}</td>
                        <td data-label="Durée">
                          <span>
                            {entry.durationMinutes === null ? '—' : formatMinutes(entry.durationMinutes)}
                            {entry.suspicious && <span className="badge-check">À vérifier</span>}
                          </span>
                        </td>
                        <td data-label="Actions">
                          <span className="row-actions">
                            <button
                              type="button"
                              className="btn-link"
                              aria-label={`Corriger : ${who}`}
                              onClick={() => setEditing({ kind: 'edit', entry })}
                            >
                              Corriger
                            </button>
                            {entry.suspicious && entry.clockOut && (
                              <button
                                type="button"
                                className="btn-link"
                                aria-label={`Confirmer : ${who}`}
                                onClick={() => setEditing({ kind: 'verify', entry })}
                              >
                                Confirmer
                              </button>
                            )}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
            <Pager label="Pages des pointages" {...meta} onChange={setPage} />
          </>
        )}
      </ResourceView>

      {editing?.kind === 'edit' && (
        <CorrectionDialog
          title={`Corriger le pointage de ${fullName(editing.entry.user)}`}
          intro="La correction s’applique tout de suite. Le motif est inscrit au journal d’audit."
          submitLabel="Corriger"
          initial={editing.entry}
          onClose={close}
          onSubmit={async (input) => {
            await updateEntry(editing.entry.id, input)
            done('Pointage corrigé.')
          }}
        />
      )}
      {editing?.kind === 'create' && (
        <CorrectionDialog
          title="Ajouter un pointage oublié"
          intro="Le motif est inscrit au journal d’audit."
          submitLabel="Ajouter"
          onClose={close}
          onSubmit={async (input) => {
            await createEntry(editing.userId, input)
            done('Pointage ajouté.')
          }}
        />
      )}
      {editing?.kind === 'verify' && (
        <ConfirmDialog
          title="Confirmer cette longue session ?"
          confirmLabel="Confirmer la session"
          onClose={close}
          onConfirm={async () => {
            await verifyEntry(editing.entry.id)
            done('Session confirmée : elle compte maintenant dans les totaux.')
          }}
        >
          <p>
            {fullName(editing.entry.user)}, {formatRange(editing.entry.clockIn, editing.entry.clockOut)} (
            {formatMinutes(editing.entry.durationMinutes ?? 0)}). Une fois confirmée, elle compte dans les totaux et
            peut déclencher une alerte de conformité.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}
