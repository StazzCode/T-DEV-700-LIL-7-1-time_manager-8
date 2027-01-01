import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { getUserReport } from '../api/reports'
import { getUser } from '../api/users'
import { ResourceView } from '../components/ResourceView'
import { TeamEntries } from '../components/TeamEntries'
import { WeekReport } from '../components/WeekReport'
import { fullName } from '../lib/person'
import { usePageTitle } from '../lib/usePageTitle'
import { useResource } from '../lib/useResource'

/** Heures et pointages d'une personne de mes équipes. */
export function MemberPage() {
  const { id = '' } = useParams()
  const resource = useResource(`user:${id}`, () => getUser(id))
  const [changes, setChanges] = useState(0)
  usePageTitle(resource.data ? fullName(resource.data) : 'Employé')

  return (
    <div className="stack">
      <ResourceView resource={resource} label="la fiche">
        {(user) => (
          <>
            <div>
              <h1>{fullName(user)}</h1>
              <p className="lead">{user.email}</p>
            </div>
            <WeekReport title="Semaine" load={(period) => getUserReport(id, period)} refreshKey={changes} />
            <section className="card" aria-labelledby="entries-title">
              <h2 id="entries-title">Pointages</h2>
              <TeamEntries filters={{ userId: id }} singlePerson onChange={() => setChanges((n) => n + 1)} />
            </section>
          </>
        )}
      </ResourceView>
    </div>
  )
}
