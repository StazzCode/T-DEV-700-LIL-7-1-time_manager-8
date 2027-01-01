import { useState } from 'react'
import { ApiError } from '../api/client'
import { listCorrections, reviewCorrection, type Correction, type CorrectionStatus } from '../api/corrections'
import { Dialog } from '../components/Dialog'
import { Field } from '../components/Field'
import { Pager } from '../components/Pager'
import { ResourceView } from '../components/ResourceView'
import { SelectField } from '../components/SelectField'
import { StatusBadge } from '../components/StatusBadge'
import { useAuth } from '../auth/useAuth'
import { formatDay, formatRange, formatTime } from '../lib/duration'
import { fullName } from '../lib/person'
import { useAction } from '../lib/useAction'
import { usePageTitle } from '../lib/usePageTitle'
import { useResource } from '../lib/useResource'

const PAGE_SIZE = 20

interface ReviewProps {
  correction: Correction
  status: 'approved' | 'rejected'
  onClose: () => void
  onDone: () => void
  /** La demande a changé entre-temps (409) : la liste est à relire, la fenêtre garde l'explication. */
  onConflict: () => void
}

function ReviewDialog({ correction, status, onClose, onDone, onConflict }: ReviewProps) {
  const [comment, setComment] = useState('')
  const { pending, error, run } = useAction()
  const approving = status === 'approved'
  return (
    <Dialog title={approving ? 'Accepter la demande ?' : 'Refuser la demande ?'} onClose={onClose}>
      <p>
        {fullName(correction.requester)}, {formatDay(correction.requestedClockIn)},{' '}
        {formatRange(correction.requestedClockIn, correction.requestedClockOut)}.{' '}
        {approving ? 'Le pointage sera mis à jour tout de suite.' : 'Le pointage actuel reste inchangé.'}
      </p>
      {error && (
        <p role="alert" className="alert">
          {error}
        </p>
      )}
      <form
        className="form"
        onSubmit={async (event) => {
          event.preventDefault()
          const reviewComment = comment.trim()
          const ok = await run(() =>
            reviewCorrection(correction.id, { status, ...(reviewComment && { reviewComment }) }).catch((cause) => {
              if (cause instanceof ApiError && cause.status === 409) onConflict()
              throw cause
            }),
          )
          if (ok) onDone()
        }}
      >
        <Field
          label="Commentaire (facultatif)"
          value={comment}
          maxLength={500}
          onChange={(e) => setComment(e.target.value)}
        />
        <div className="actions">
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className={approving ? 'btn' : 'btn btn--danger'} disabled={pending}>
            {approving ? 'Accepter' : 'Refuser'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}

/** Demandes de correction des équipes du manager (R-11). */
export function ReviewPage() {
  usePageTitle('Demandes à valider')
  const { user } = useAuth()
  const [status, setStatus] = useState<CorrectionStatus | ''>('pending')
  const [page, setPage] = useState(1)
  const [reviewing, setReviewing] = useState<Pick<ReviewProps, 'correction' | 'status'> | null>(null)
  const [message, setMessage] = useState('')
  const resource = useResource(`corrections:team:${status}:${page}`, () =>
    listCorrections({ scope: 'team', status: status || undefined, page, pageSize: PAGE_SIZE }),
  )

  return (
    <div className="stack">
      <h1>Demandes de correction</h1>
      <div className="filters">
        <SelectField
          label="Statut"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as CorrectionStatus | '')
            setPage(1)
          }}
        >
          <option value="pending">En attente</option>
          <option value="approved">Acceptées</option>
          <option value="rejected">Refusées</option>
          <option value="">Toutes</option>
        </SelectField>
      </div>
      <output className="page-message">{message}</output>

      <ResourceView resource={resource} label="les demandes">
        {({ data, meta }) => (
          <>
            {data.length === 0 ? (
              <p>{status === 'pending' ? 'Aucune demande en attente.' : 'Aucune demande pour ce statut.'}</p>
            ) : (
              <ul className="requests">
                {data.map((item) => (
                  <li key={item.id} className="card">
                    <div className="card__head">
                      <h2>
                        {fullName(item.requester)}, {formatDay(item.requestedClockIn)}
                      </h2>
                      <StatusBadge status={item.status} />
                    </div>
                    <dl className="facts">
                      <div>
                        <dt>Pointage d’origine</dt>
                        <dd>
                          {item.currentClockIn ? formatRange(item.currentClockIn, item.currentClockOut) : 'Oublié'}
                        </dd>
                      </div>
                      <div>
                        <dt>Horaires demandés</dt>
                        <dd>{formatRange(item.requestedClockIn, item.requestedClockOut)}</dd>
                      </div>
                      <div>
                        <dt>Motif</dt>
                        <dd>{item.reason}</dd>
                      </div>
                      {item.reviewComment && (
                        <div>
                          <dt>Réponse</dt>
                          <dd>{item.reviewComment}</dd>
                        </div>
                      )}
                    </dl>
                    {item.status === 'pending' && item.entryClockOut && item.entryClockOut !== item.currentClockOut && (
                      <p className="notice">
                        Depuis cette demande, le départ a été pointé à {formatTime(item.entryClockOut)}.
                      </p>
                    )}
                    {item.status === 'pending' && item.requester.id !== user?.id && (
                      <div className="actions">
                        <button
                          type="button"
                          className="btn btn--secondary"
                          aria-label={`Refuser la demande de ${fullName(item.requester)}`}
                          onClick={() => setReviewing({ correction: item, status: 'rejected' })}
                        >
                          Refuser
                        </button>
                        <button
                          type="button"
                          className="btn"
                          aria-label={`Accepter la demande de ${fullName(item.requester)}`}
                          onClick={() => setReviewing({ correction: item, status: 'approved' })}
                        >
                          Accepter
                        </button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
            <Pager label="Pages des demandes" {...meta} onChange={setPage} />
          </>
        )}
      </ResourceView>

      {reviewing && (
        <ReviewDialog
          {...reviewing}
          onClose={() => setReviewing(null)}
          onConflict={resource.reload}
          onDone={() => {
            setMessage(reviewing.status === 'approved' ? 'Demande acceptée.' : 'Demande refusée.')
            setReviewing(null)
            resource.reload()
          }}
        />
      )}
    </div>
  )
}
