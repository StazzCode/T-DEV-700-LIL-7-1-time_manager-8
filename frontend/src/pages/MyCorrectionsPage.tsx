import { useState } from 'react'
import { Link } from 'react-router-dom'
import { listCorrections } from '../api/corrections'
import { Pager } from '../components/Pager'
import { ResourceView } from '../components/ResourceView'
import { StatusBadge } from '../components/StatusBadge'
import { formatDay, formatRange } from '../lib/duration'
import { usePageTitle } from '../lib/usePageTitle'
import { useResource } from '../lib/useResource'

const PAGE_SIZE = 20

export function MyCorrectionsPage() {
  usePageTitle('Mes demandes')
  const [page, setPage] = useState(1)
  const resource = useResource(`corrections:mine:${page}`, () => listCorrections({ page, pageSize: PAGE_SIZE }))

  return (
    <div className="stack">
      <h1>Mes demandes de correction</h1>
      <ResourceView resource={resource} label="vos demandes">
        {({ data, meta }) => (
          <>
            {data.length === 0 ? (
              <p>
                Aucune demande. Pour corriger un pointage, ouvrez votre <Link to="/history">historique</Link>.
              </p>
            ) : (
              <ul className="requests">
                {data.map((item) => (
                  <li key={item.id} className="card">
                    <div className="card__head">
                      <h2>{formatDay(item.requestedClockIn)}</h2>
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
                      {item.reviewer && (
                        <div>
                          <dt>
                            Réponse de {item.reviewer.firstName} {item.reviewer.lastName}
                          </dt>
                          <dd>{item.reviewComment || 'Sans commentaire'}</dd>
                        </div>
                      )}
                    </dl>
                  </li>
                ))}
              </ul>
            )}
            <Pager label="Pages des demandes" {...meta} onChange={setPage} />
          </>
        )}
      </ResourceView>
    </div>
  )
}
