import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createTeam, listTeams } from '../api/teams'
import { Pager } from '../components/Pager'
import { ResourceView } from '../components/ResourceView'
import { TeamDialog } from '../components/TeamDialog'
import { fullName } from '../lib/person'
import { usePageTitle } from '../lib/usePageTitle'
import { useResource } from '../lib/useResource'

const PAGE_SIZE = 20

export function TeamsPage() {
  usePageTitle('Équipes')
  const navigate = useNavigate()
  const [page, setPage] = useState(1)
  const [creating, setCreating] = useState(false)
  const resource = useResource(`teams:${page}`, () => listTeams({ page, pageSize: PAGE_SIZE }))

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Équipes</h1>
        <button type="button" className="btn" onClick={() => setCreating(true)}>
          Créer une équipe
        </button>
      </div>
      <ResourceView resource={resource} label="les équipes">
        {({ data, meta }) => (
          <>
            {data.length === 0 ? (
              <p>Aucune équipe pour le moment. Créez la première pour suivre ses heures.</p>
            ) : (
              <ul className="requests">
                {data.map((team) => (
                  <li key={team.id} className="card">
                    <h2>
                      <Link to={`/teams/${team.id}`}>{team.name}</Link>
                    </h2>
                    {team.description && <p>{team.description}</p>}
                    <p className="lead">
                      {team.memberCount} {team.memberCount > 1 ? 'membres' : 'membre'} · dirigée par{' '}
                      {fullName(team.manager)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
            <Pager label="Pages des équipes" {...meta} onChange={setPage} />
          </>
        )}
      </ResourceView>
      {creating && (
        <TeamDialog
          title="Créer une équipe"
          onClose={() => setCreating(false)}
          onSubmit={async (input) => {
            const team = await createTeam(input)
            navigate(`/teams/${team.id}`)
          }}
        />
      )}
    </div>
  )
}
