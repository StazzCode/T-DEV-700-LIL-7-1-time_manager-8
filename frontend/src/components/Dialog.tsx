import { useEffect, useId, useRef, type ReactNode } from 'react'
import { focusTitle } from '../lib/focusTitle'

interface Props {
  title: string
  onClose: () => void
  /** Faux : Échap ne ferme pas, il faut utiliser un bouton de la fenêtre. */
  dismissible?: boolean
  children: ReactNode
}

/**
 * Fenêtre modale native : le navigateur gère le focus, la page inerte derrière et la touche Échap.
 * Elle s'ouvre au montage : le parent l'affiche ou la retire.
 */
export function Dialog({ title, onClose, dismissible = true, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    // L'élément disparaît du DOM à la fermeture : le navigateur ne peut pas rendre le focus lui-même.
    const opener = document.activeElement
    if (!dialog.open) dialog.showModal()
    return () => {
      dialog.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
      else focusTitle()
    }
  }, [])

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        if (dismissible) onClose()
      }}
      // Chrome ferme de force au second appui sur Échap, sans passer par `cancel`.
      onClose={(event) => {
        if (event.currentTarget.open) return
        if (dismissible) onClose()
        else event.currentTarget.showModal()
      }}
    >
      <h1 id={titleId}>{title}</h1>
      {children}
    </dialog>
  )
}
