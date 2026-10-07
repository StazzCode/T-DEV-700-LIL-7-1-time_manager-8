import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Navigate, useLocation } from 'react-router-dom'
import { z } from 'zod'
import { AuthError } from '../auth/authContext'
import { useAuth } from '../auth/useAuth'
import { Field } from '../components/Field'
import { usePageTitle } from '../lib/usePageTitle'

const schema = z.object({
  email: z.string().trim().min(1, 'Saisissez votre email.').email('Saisissez un email valide.'),
  password: z.string().min(1, 'Saisissez votre mot de passe.'),
})
type FormValues = z.infer<typeof schema>

function loginErrorMessage(error: unknown): string {
  if (error instanceof AuthError) {
    if (error.message === 'not_configured') {
      return "La connexion n'est pas configurée : VITE_NEON_AUTH_URL est absente (voir le fichier .env)."
    }
    if (error.status === 429) return 'Trop de tentatives. Réessayez dans quelques minutes.'
    // Une même phrase pour « email inconnu » et « mauvais mot de passe » : on ne révèle pas quels comptes existent.
    if (error.status >= 400 && error.status < 500) return 'Email ou mot de passe incorrect.'
  }
  return 'Le service de connexion est indisponible. Réessayez dans un instant.'
}

export function LoginPage() {
  usePageTitle('Connexion')
  const { user, status, configured, login } = useAuth()
  const location = useLocation()
  const [submitError, setSubmitError] = useState('')
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })

  if (status === 'loading') return <output>Chargement…</output>
  if (user) return <Navigate to={(location.state as { from?: string } | null)?.from ?? '/'} replace />

  async function onSubmit({ email, password }: FormValues) {
    setSubmitError('')
    try {
      await login(email, password)
    } catch (error) {
      setSubmitError(loginErrorMessage(error))
    }
  }

  return (
    <div className="stack">
      <h1>Connexion</h1>
      {!configured && (
        <p role="alert" className="alert">
          {loginErrorMessage(new AuthError(0, 'not_configured'))}
        </p>
      )}
      {submitError && (
        <p role="alert" className="alert">
          {submitError}
        </p>
      )}
      <form className="form" noValidate onSubmit={handleSubmit(onSubmit)}>
        <Field
          label="Email"
          type="email"
          autoComplete="username"
          error={errors.email?.message}
          {...register('email')}
        />
        <Field
          label="Mot de passe"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        <button type="submit" className="btn" disabled={isSubmitting}>
          Se connecter
        </button>
      </form>
    </div>
  )
}
