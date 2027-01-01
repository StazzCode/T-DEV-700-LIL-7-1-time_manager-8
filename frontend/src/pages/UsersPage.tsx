import { useState } from 'react'
import { createUser, deleteUser, listUsers, resetPassword, updateUser, type User } from '../api/users'
import { useAuth } from '../auth/useAuth'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Field } from '../components/Field'
import { Pager } from '../components/Pager'
import { PasswordDialog } from '../components/PasswordDialog'
import { ResourceView } from '../components/ResourceView'
import { UserDialog } from '../components/UserDialog'
import { formatMinutes } from '../lib/duration'
import { fullName, ROLE_LABELS } from '../lib/person'
import { useDebounced } from '../lib/useDebounced'
import { usePageTitle } from '../lib/usePageTitle'
import { useResource } from '../lib/useResource'

const PAGE_SIZE = 20

type Open =
  | { kind: 'create' }
  | { kind: 'edit' | 'delete' | 'reset'; user: User }
  | { kind: 'password'; name: string; password: string }

export function UsersPage() {
  usePageTitle('Utilisateurs')
  const { user: me } = useAuth()
  const [search, setSearch] = useState('')
  const q = useDebounced(search.trim())
  const [page, setPage] = useState(1)
  const [open, setOpen] = useState<Open | null>(null)
  const [message, setMessage] = useState('')
  const resource = useResource(`users:${q}:${page}`, () => listUsers({ q, page, pageSize: PAGE_SIZE }))

  const close = () => setOpen(null)
  function done(text: string) {
    close()
    setMessage(text)
    resource.reload()
  }

  return (
    <div className="stack">
      <div className="page-head">
        <h1>Utilisateurs</h1>
        <button type="button" className="btn" onClick={() => setOpen({ kind: 'create' })}>
          Créer un compte
        </button>
      </div>
      <search className="filters">
        <Field
          label="Rechercher par nom ou email"
          type="search"
          autoComplete="off"
          value={search}
          onChange={(e) => {
            setSearch(e.target.value)
            setPage(1)
          }}
        />
      </search>
      <output className="page-message">{message}</output>

      <ResourceView resource={resource} label="les utilisateurs">
        {({ data, meta }) => (
          <>
            {data.length === 0 ? (
              <p>Aucun compte ne correspond à cette recherche.</p>
            ) : (
              <table className="table">
                <caption className="visually-hidden">Comptes, par nom</caption>
                <thead>
                  <tr>
                    <th scope="col">Nom</th>
                    <th scope="col">Email</th>
                    <th scope="col">Rôle</th>
                    <th scope="col">Contrat</th>
                    <th scope="col">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {data.map((user) => (
                    <tr key={user.id}>
                      <th scope="row">{fullName(user)}</th>
                      <td data-label="Email" className="break">
                        {user.email}
                      </td>
                      <td data-label="Rôle">{ROLE_LABELS[user.role]}</td>
                      <td data-label="Contrat">{formatMinutes(user.weeklyHours * 60)}</td>
                      <td data-label="Actions">
                        <span className="row-actions">
                          <button
                            type="button"
                            className="btn-link"
                            aria-label={`Modifier ${fullName(user)}`}
                            onClick={() => setOpen({ kind: 'edit', user })}
                          >
                            Modifier
                          </button>
                          {/* Le serveur refuse sur un autre manager et sur soi-même : on ne le propose pas. */}
                          {user.role === 'employee' && (
                            <button
                              type="button"
                              className="btn-link"
                              aria-label={`Nouveau mot de passe pour ${fullName(user)}`}
                              onClick={() => setOpen({ kind: 'reset', user })}
                            >
                              Mot de passe
                            </button>
                          )}
                          {user.id !== me?.id && (
                            <button
                              type="button"
                              className="btn-link"
                              aria-label={`Supprimer ${fullName(user)}`}
                              onClick={() => setOpen({ kind: 'delete', user })}
                            >
                              Supprimer
                            </button>
                          )}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            <Pager label="Pages des utilisateurs" {...meta} onChange={setPage} />
          </>
        )}
      </ResourceView>

      {open?.kind === 'create' && (
        <UserDialog
          onClose={close}
          onSubmit={async (input) => {
            const created = await createUser(input)
            done(`Compte de ${fullName(created)} créé.`)
            setOpen({ kind: 'password', name: fullName(created), password: created.temporaryPassword })
          }}
        />
      )}
      {open?.kind === 'edit' && (
        <UserDialog
          user={open.user}
          onClose={close}
          onSubmit={async ({ email: _email, ...input }) => {
            await updateUser(open.user.id, input)
            done(`Compte de ${fullName(input)} modifié.`)
          }}
        />
      )}
      {open?.kind === 'reset' && (
        <ConfirmDialog
          title={`Donner un nouveau mot de passe à ${fullName(open.user)} ?`}
          confirmLabel="Générer un mot de passe"
          onClose={close}
          onConfirm={async () => {
            const { temporaryPassword } = await resetPassword(open.user.id)
            setOpen({ kind: 'password', name: fullName(open.user), password: temporaryPassword })
          }}
        >
          <p>L’ancien mot de passe ne fonctionnera plus et ses sessions ouvertes seront fermées.</p>
        </ConfirmDialog>
      )}
      {open?.kind === 'delete' && (
        <ConfirmDialog
          title={`Supprimer le compte de ${fullName(open.user)} ?`}
          confirmLabel="Supprimer le compte"
          onClose={close}
          onConfirm={async () => {
            await deleteUser(open.user.id)
            done('Compte supprimé et données personnelles anonymisées.')
          }}
        >
          <p>
            Ses données personnelles seront anonymisées (RGPD). Cette action est définitive. Ses pointages restent
            comptés, sans son nom.
          </p>
        </ConfirmDialog>
      )}
      {open?.kind === 'password' && <PasswordDialog name={open.name} password={open.password} onClose={close} />}
    </div>
  )
}
