import { useState } from 'react'
import { Dialog } from './Dialog'

interface Props {
  name: string
  password: string
  onClose: () => void
}

/** Mot de passe provisoire : le serveur ne le renvoie qu'une fois. */
export function PasswordDialog({ name, password, onClose }: Props) {
  const [message, setMessage] = useState('')

  async function copy() {
    try {
      await navigator.clipboard.writeText(password)
      setMessage('Mot de passe copié.')
    } catch {
      setMessage('Copie impossible : sélectionnez le mot de passe à la main.')
    }
  }

  return (
    <Dialog title={`Mot de passe provisoire de ${name}`} onClose={onClose} dismissible={false}>
      <p>
        Transmettez-le en personne. Il ne sera plus affiché après la fermeture de cette fenêtre. {name} pourra le
        changer dans « Mon compte ».
      </p>
      <p className="secret">
        <code>{password}</code>
      </p>
      <output>{message}</output>
      <div className="actions">
        <button type="button" className="btn btn--secondary" onClick={copy}>
          Copier
        </button>
        <button type="button" className="btn" onClick={onClose}>
          J’ai noté le mot de passe
        </button>
      </div>
    </Dialog>
  )
}
