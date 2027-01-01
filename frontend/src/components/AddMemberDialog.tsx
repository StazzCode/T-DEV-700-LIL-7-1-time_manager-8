import { useState } from 'react'
import { addMember, type TeamDetail } from '../api/teams'
import { listUsers } from '../api/users'
import { fullName } from '../lib/person'
import { useAction } from '../lib/useAction'
import { useDebounced } from '../lib/useDebounced'
import { useResource } from '../lib/useResource'
import { Dialog } from './Dialog'
import { Field } from './Field'
import { ResourceView } from './ResourceView'

interface Props {
  team: TeamDetail
  onAdded: (name: string) => void
  onClose: () => void
}

export function AddMemberDialog({ team, onAdded, onClose }: Props) {
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const { pending, error, run } = useAction()
  const users = useResource(`users:add:${q}`, () => listUsers({ q, pageSize: 20 }))
  const taken = new Set([team.manager.id, ...team.members.map((m) => m.id)])

  return (
    <Dialog title={`Ajouter un membre à ${team.name}`} onClose={onClose}>
      <div className="stack">
        {error && (
          <p role="alert" className="alert">
            {error}
          </p>
        )}
        <Field
          label="Rechercher par nom ou email"
          type="search"
          autoComplete="off"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <ResourceView resource={users} label="les personnes">
          {({ data, meta }) => {
            const available = data.filter((u) => !taken.has(u.id))
            const more = meta.total > data.length && (
              <p className="lead">
                {data.length} personnes sur {meta.total} sont affichées. Précisez la recherche pour trouver les autres.
              </p>
            )
            const list = available.length === 0 ? (
              <p>Aucune personne à ajouter pour cette recherche.</p>
            ) : (
              <ul className="picker">
                {available.map((user) => (
                  <li key={user.id}>
                    <span>
                      {fullName(user)}
                      <small>{user.email}</small>
                    </span>
                    <button
                      type="button"
                      className="btn btn--secondary"
                      disabled={pending}
                      aria-label={`Ajouter ${fullName(user)}`}
                      onClick={async () => {
                        if (await run(() => addMember(team.id, user.id))) onAdded(fullName(user))
                      }}
                    >
                      Ajouter
                    </button>
                  </li>
                ))}
              </ul>
            )
            return (
              <>
                {list}
                {more}
              </>
            )
          }}
        </ResourceView>
        <div className="actions">
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Fermer
          </button>
        </div>
      </div>
    </Dialog>
  )
}
