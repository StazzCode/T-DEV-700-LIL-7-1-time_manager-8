import type { ReactNode } from 'react'
import { useAction } from '../lib/useAction'
import { Dialog } from './Dialog'

interface Props {
  title: string
  confirmLabel: string
  children: ReactNode
  onConfirm: () => Promise<unknown>
  onClose: () => void
}

/** Confirmation avant une action difficile à annuler. « Annuler » vient en premier : le navigateur y place le focus. */
export function ConfirmDialog({ title, confirmLabel, children, onConfirm, onClose }: Props) {
  const { pending, error, run } = useAction()
  return (
    <Dialog title={title} onClose={onClose}>
      {children}
      {error && (
        <p role="alert" className="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="button" className="btn btn--secondary" onClick={onClose}>
          Annuler
        </button>
        <button type="button" className="btn btn--danger" disabled={pending} onClick={() => void run(onConfirm)}>
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  )
}
