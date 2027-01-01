import { useState } from 'react'
import type { TeamInput } from '../api/teams'
import { useAction } from '../lib/useAction'
import { Dialog } from './Dialog'
import { Field } from './Field'

interface Props {
  title: string
  initial?: { name: string; description: string | null }
  onSubmit: (input: TeamInput) => Promise<unknown>
  onClose: () => void
}

export function TeamDialog({ title, initial, onSubmit, onClose }: Props) {
  const [name, setName] = useState(initial?.name ?? '')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [nameError, setNameError] = useState<string>()
  const { pending, error, run } = useAction()

  return (
    <Dialog title={title} onClose={onClose}>
      {error && (
        <p role="alert" className="alert">
          {error}
        </p>
      )}
      <form
        className="form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          if (!name.trim()) {
            setNameError('Donnez un nom à l’équipe.')
            return
          }
          setNameError(undefined)
          void run(() => onSubmit({ name: name.trim(), description: description.trim() }))
        }}
      >
        <Field
          label="Nom"
          value={name}
          maxLength={100}
          required
          error={nameError}
          onChange={(e) => setName(e.target.value)}
        />
        <Field
          label="Description (facultatif)"
          value={description}
          maxLength={500}
          onChange={(e) => setDescription(e.target.value)}
        />
        <div className="actions">
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="btn" disabled={pending}>
            Enregistrer
          </button>
        </div>
      </form>
    </Dialog>
  )
}
