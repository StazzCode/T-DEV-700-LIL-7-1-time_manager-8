import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { AuthError } from '../auth/authContext'
import { useAuth } from '../auth/useAuth'
import { Field } from '../components/Field'
import { usePageTitle } from '../lib/usePageTitle'

// 8 caractères : minimum par défaut de Better Auth.
const schema = z
  .object({
    current: z.string().min(1, 'Saisissez votre mot de passe actuel.'),
    next: z.string().min(8, 'Choisissez au moins 8 caractères.'),
  })
  .refine((v) => v.next !== v.current, {
    path: ['next'],
    message: 'Choisissez un mot de passe différent de l’actuel.',
  })
type FormValues = z.infer<typeof schema>

function errorMessage(error: unknown): string {
  if (error instanceof AuthError) {
    if (error.status === 429) return 'Trop de tentatives. Réessayez dans quelques minutes.'
    if (error.status === 400) return 'Le mot de passe actuel est incorrect.'
    if (error.status === 401) return 'Votre session a expiré. Reconnectez-vous.'
  }
  return 'Le mot de passe n’a pas pu être changé. Réessayez dans un instant.'
}

export function AccountPage() {
  usePageTitle('Mon compte')
  const { user, role, changePassword } = useAuth()
  const [submitError, setSubmitError] = useState('')
  const [done, setDone] = useState(false)
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  async function onSubmit({ current, next }: FormValues) {
    setSubmitError('')
    setDone(false)
    try {
      await changePassword(current, next)
      reset()
      setDone(true)
    } catch (error) {
      setSubmitError(errorMessage(error))
    }
  }

  return (
    <div className="stack">
      <h1>Mon compte</h1>
      <dl className="facts">
        <div>
          <dt>Nom</dt>
          <dd>{user?.name}</dd>
        </div>
        <div>
          <dt>Email</dt>
          <dd>{user?.email}</dd>
        </div>
        <div>
          <dt>Rôle</dt>
          <dd>{role === 'manager' ? 'Manager' : 'Employé'}</dd>
        </div>
      </dl>

      <section className="card" aria-labelledby="password-title">
        <h2 id="password-title">Changer mon mot de passe</h2>
        {submitError && (
          <p role="alert" className="alert">
            {submitError}
          </p>
        )}
        <form className="form" noValidate onSubmit={handleSubmit(onSubmit)}>
          {/* Champ caché : permet au gestionnaire de mots de passe de savoir quel compte mettre à jour. */}
          <input type="email" name="username" autoComplete="username" value={user?.email ?? ''} readOnly hidden />
          <Field
            label="Mot de passe actuel"
            type="password"
            autoComplete="current-password"
            required
            error={errors.current?.message}
            {...register('current')}
          />
          <Field
            label="Nouveau mot de passe"
            type="password"
            autoComplete="new-password"
            required
            error={errors.next?.message}
            {...register('next')}
          />
          <button type="submit" className="btn" disabled={isSubmitting}>
            {isSubmitting ? 'Enregistrement…' : 'Changer le mot de passe'}
          </button>
          <output>{done && 'Mot de passe changé. Vos autres sessions sont fermées.'}</output>
        </form>
      </section>
    </div>
  )
}
