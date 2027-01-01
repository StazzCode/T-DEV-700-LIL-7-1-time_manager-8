import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { ApiError } from '../api/client'
import { toLocalInput } from '../lib/paris'
import { sessionSchema, toInstant, type SessionTimes, type SessionValues } from '../lib/sessionSchema'
import { Dialog } from './Dialog'
import { Field } from './Field'

export interface SessionInput {
  clockIn: string
  clockOut: string
  reason: string
}

interface Props {
  title: string
  submitLabel: string
  intro?: string
  /** Horaires actuels, pour préremplir le formulaire. */
  initial?: SessionTimes
  onSubmit: (input: SessionInput) => Promise<unknown>
  onClose: () => void
}

/** Saisie d'une session : arrivée, sortie et motif. Les heures sont celles de Paris. */
export function CorrectionDialog({ title, submitLabel, intro, initial, onSubmit, onClose }: Props) {
  const [submitError, setSubmitError] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SessionValues>({
    resolver: zodResolver(sessionSchema(initial)),
    defaultValues: {
      clockIn: initial ? toLocalInput(initial.clockIn) : '',
      clockOut: initial?.clockOut ? toLocalInput(initial.clockOut) : '',
      reason: '',
    },
  })

  async function submit({ clockIn, clockOut, reason }: SessionValues) {
    setSubmitError('')
    try {
      await onSubmit({
        clockIn: toInstant(clockIn, initial?.clockIn),
        clockOut: toInstant(clockOut, initial?.clockOut),
        reason,
      })
    } catch (error) {
      setSubmitError(error instanceof ApiError ? error.message : 'Envoi impossible, réessayez.')
    }
  }

  return (
    <Dialog title={title} onClose={onClose}>
      {intro && <p>{intro}</p>}
      {submitError && (
        <p role="alert" className="alert">
          {submitError}
        </p>
      )}
      <form className="form" noValidate onSubmit={handleSubmit(submit)}>
        <Field label="Arrivée" type="datetime-local" required error={errors.clockIn?.message} {...register('clockIn')} />
        <Field label="Sortie" type="datetime-local" required error={errors.clockOut?.message} {...register('clockOut')} />
        <Field label="Motif" maxLength={500} required error={errors.reason?.message} {...register('reason')} />
        <div className="actions">
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="btn" disabled={isSubmitting}>
            {isSubmitting ? 'Envoi…' : submitLabel}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
