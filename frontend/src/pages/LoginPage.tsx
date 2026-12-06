import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Navigate, useLocation } from 'react-router-dom'
import { z } from 'zod'
import { AuthError } from '../auth/authContext'
import { useAuth } from '../auth/useAuth'
import { Field } from '../components/Field'
import { ClockCharacter } from '../components/ClockCharacter'
import { greeting } from '../lib/greeting'
import { usePageTitle } from '../lib/usePageTitle'

const schema = z.object({
  email: z.string().trim().min(1, 'Saisissez votre email.').email('Saisissez un email valide.'),
  password: z.string().min(1, 'Saisissez votre mot de passe.'),
})
type FormValues = z.infer<typeof schema>

function loginErrorMessage(error: unknown): string {
  if (error instanceof AuthError) {
    if (error.status === 429) return 'Trop de tentatives. Réessayez dans quelques minutes.'
    // Une même phrase pour « email inconnu » et « mauvais mot de passe » : on ne révèle pas quels comptes existent.
    if (error.status >= 400 && error.status < 500) return 'Email ou mot de passe incorrect.'
  }
  return 'Le service de connexion est indisponible. Réessayez dans un instant.'
}

export function LoginPage() {
  usePageTitle('Connexion')
  const { user, status, login } = useAuth()
  const location = useLocation()
  const [submitError, setSubmitError] = useState('')
  const [hello] = useState(() => greeting(new Date()))
  const [errorCount, setErrorCount] = useState(0)
  const [angry, setAngry] = useState(false)
  const [focused, setFocused] = useState<string | null>(null)
  const [showPassword, setShowPassword] = useState(false)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema) })
  const formRef = useRef<HTMLFormElement>(null)

  // On suit le champ actif : le personnage ferme les yeux pendant la saisie du mot de passe (focusin/focusout remontent jusqu'au formulaire).
  useEffect(() => {
    const form = formRef.current
    if (!form) return
    const onIn = (event: FocusEvent) => setFocused((event.target as HTMLInputElement).name || null)
    const onOut = () => setFocused(null)
    form.addEventListener('focusin', onIn)
    form.addEventListener('focusout', onOut)
    return () => {
      form.removeEventListener('focusin', onIn)
      form.removeEventListener('focusout', onOut)
    }
  }, [status])

  const eyesClosed = focused === 'password' && !showPassword

  if (status === 'loading') return <output>Chargement…</output>
  if (user) return <Navigate to={(location.state as { from?: string } | null)?.from ?? '/'} replace />

  async function onSubmit({ email, password }: FormValues) {
    setSubmitError('')
    try {
      await login(email, password)
    } catch (error) {
      setSubmitError(loginErrorMessage(error))
      setErrorCount((n) => n + 1)
      setAngry(true)
      setTimeout(() => setAngry(false), 1600)
    }
  }

  return (
    <div className="login">
      <aside className="login__panel">
        <p className="login__brand">Time Manager</p>
        <ClockCharacter eyesClosed={eyesClosed} errorKey={errorCount} angry={angry} />
        <ul className="login__rules" aria-label="Règles de conformité suivies">
          <li>
            <strong>10 h</strong> de travail maximum par jour
          </li>
          <li>
            <strong>48 h</strong> maximum par semaine
          </li>
          <li>
            <strong>11 h</strong> de repos entre deux journées
          </li>
        </ul>
      </aside>
      <div className="login__side">
        <div className="login__form">
          <h1>Connexion</h1>
          <p className="login__hint">{hello}</p>
          {submitError && (
            <p role="alert" className="alert">
              {submitError}
            </p>
          )}
          <form ref={formRef} className="form" noValidate onSubmit={handleSubmit(onSubmit)}>
            <Field
              label="Email"
              type="email"
              autoComplete="username"
              error={errors.email?.message}
              {...register('email')}
            />
            <Field
              label="Mot de passe"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              error={errors.password?.message}
              {...register('password')}
            />
            <label className="check">
              <input
                type="checkbox"
                checked={showPassword}
                onChange={(e) => setShowPassword(e.target.checked)}
              />
              Afficher le mot de passe
            </label>
            <button type="submit" className="btn btn--block" disabled={isSubmitting}>
              {isSubmitting ? 'Connexion…' : 'Se connecter'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
