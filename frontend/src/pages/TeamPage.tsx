import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { deleteTeam, getTeam, removeMember, updateTeam } from '../api/teams'
import type { UserSummary } from '../api/types'
import { useAuth } from '../auth/useAuth'
import { AddMemberDialog } from '../components/AddMemberDialog'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { ResourceView } from '../components/ResourceView'
import { TeamDialog } from '../components/TeamDialog'
import { TeamReport } from '../components/TeamReport'
import { fullName } from '../lib/person'
import { usePageTitle } from '../lib/usePageTitle'
import { useResource } from '../lib/useResource'

type Open = { kind: 'add' | 'edit' | 'delete' } | { kind: 'remove'; member: UserSummary }

export function TeamPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const resource = useResource(`team:${id}`, () => getTeam(id))
  const [open, setOpen] = useState<Open | null>(null)
  const [message, setMessage] = useState('')
  const [changes, setChanges] = useState(0)
  usePageTitle(resource.data?.name ?? 'Équipe')

  const close = () => setOpen(null)
  function done(text: string) {
    close()
    setMessage(text)
    setChanges((n) => n + 1)
    resource.reload()
  }

  return (
    <div className="stack">
      <Link to="/teams">Toutes les équipes</Link>
      <ResourceView resource={resource} label="l’équipe">
        {(team) => {
          // Seul le manager de l'équipe la modifie et voit ses rapports ; le serveur applique la même règle.
          const mine = team.manager.id === user?.id
          return (
            <>
              <div className="page-head">
                <div>
                  <h1>{team.name}</h1>
                  <p className="lead">
                    {team.description && `${team.description} · `}dirigée par {fullName(team.manager)}
                  </p>
                </div>
                {mine && (
                  <div className="actions">
                    <button type="button" className="btn btn--secondary" onClick={() => setOpen({ kind: 'edit' })}>
                      Modifier
                    </button>
                    <button type="button" className="btn btn--secondary" onClick={() => setOpen({ kind: 'delete' })}>
                      Supprimer
                    </button>
                    <button type="button" className="btn" onClick={() => setOpen({ kind: 'add' })}>
                      Ajouter un membre
                    </button>
                  </div>
                )}
              </div>
              <output className="page-message">{message}</output>

              {mine ? (
                <TeamReport
                  teamId={team.id}
                  refreshKey={changes}
                  onRemove={(member) => setOpen({ kind: 'remove', member })}
                />
              ) : (
                <ul>
                  {team.members.map((member) => (
                    <li key={member.id}>{fullName(member)}</li>
                  ))}
                </ul>
              )}

              {open?.kind === 'add' && (
                <AddMemberDialog team={team} onClose={close} onAdded={(name) => done(`${name} a rejoint l’équipe.`)} />
              )}
              {open?.kind === 'edit' && (
                <TeamDialog
                  title="Modifier l’équipe"
                  initial={team}
                  onClose={close}
                  onSubmit={async (input) => {
                    await updateTeam(team.id, input)
                    done('Équipe modifiée.')
                  }}
                />
              )}
              {open?.kind === 'remove' && (
                <ConfirmDialog
                  title={`Retirer ${fullName(open.member)} de l’équipe ?`}
                  confirmLabel="Retirer"
                  onClose={close}
                  onConfirm={async () => {
                    await removeMember(team.id, open.member.id)
                    done(`${fullName(open.member)} ne fait plus partie de l’équipe.`)
                  }}
                >
                  <p>Son compte et ses pointages sont conservés, mais vous ne les verrez plus dans cette équipe.</p>
                </ConfirmDialog>
              )}
              {open?.kind === 'delete' && (
                <ConfirmDialog
                  title={`Supprimer l’équipe ${team.name} ?`}
                  confirmLabel="Supprimer l’équipe"
                  onClose={close}
                  onConfirm={async () => {
                    await deleteTeam(team.id)
                    navigate('/teams')
                  }}
                >
                  <p>Les comptes et les pointages de ses membres sont conservés.</p>
                </ConfirmDialog>
              )}
            </>
          )
        }}
      </ResourceView>
    </div>
  )
}
