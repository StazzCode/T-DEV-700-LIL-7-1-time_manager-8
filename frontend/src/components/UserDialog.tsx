import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import type { User, UserInput } from '../api/users'
import { useAction } from '../lib/useAction'
import { Dialog } from './Dialog'
import { Field } from './Field'
import { SelectField } from './SelectField'

const schema = z.object({
  firstName: z.string().trim().min(1, 'Saisissez le prénom.').max(100, '100 caractères au maximum.'),
  lastName: z.string().trim().min(1, 'Saisissez le nom.').max(100, '100 caractères au maximum.'),
  email: z.email('Saisissez un email valide.'),
  phone: z.string().trim().max(30, '30 caractères au maximum.'),
  role: z.enum(['employee', 'manager']),
  weeklyHours: z
    .number('Saisissez un nombre d’heures.')
    .min(0, 'Entre 0 et 48 heures.')
    .max(48, 'Entre 0 et 48 heures.'),
})
// L'email ne se modifie pas : on ne bloque pas l'édition d'un compte à cause de lui.
const editSchema = schema.extend({ email: z.string() })
type FormValues = z.infer<typeof schema>

interface Props {
  /** Absent : création d'un compte. */
  user?: User
  onSubmit: (input: UserInput & { email: string }) => Promise<unknown>
  onClose: () => void
}

export function UserDialog({ user, onSubmit, onClose }: Props) {
  const { pending, error, run } = useAction()
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(user ? editSchema : schema),
    defaultValues: {
      firstName: user?.firstName ?? '',
      lastName: user?.lastName ?? '',
      email: user?.email ?? '',
      phone: user?.phone ?? '',
      role: user?.role ?? 'employee',
      weeklyHours: user?.weeklyHours ?? 35,
    },
  })

  return (
    <Dialog title={user ? 'Modifier le compte' : 'Créer un compte'} onClose={onClose}>
      {error && (
        <p role="alert" className="alert">
          {error}
        </p>
      )}
      <form
        className="form"
        noValidate
        autoComplete="off"
        onSubmit={handleSubmit(({ phone, ...values }) =>
          run(() => onSubmit({ ...values, ...((phone || user?.phone) && { phone }) })),
        )}
      >
        <Field label="Prénom" required error={errors.firstName?.message} {...register('firstName')} />
        <Field label="Nom" required error={errors.lastName?.message} {...register('lastName')} />
        <Field
          label="Email"
          type="email"
          required
          readOnly={Boolean(user)}
          error={errors.email?.message}
          {...register('email')}
        />
        <Field label="Téléphone (facultatif)" type="tel" error={errors.phone?.message} {...register('phone')} />
        <SelectField label="Rôle" {...register('role')}>
          <option value="employee">Employé</option>
          <option value="manager">Manager</option>
        </SelectField>
        <Field
          label="Heures par semaine"
          type="number"
          min={0}
          max={48}
          step={0.5}
          required
          error={errors.weeklyHours?.message}
          {...register('weeklyHours', { valueAsNumber: true })}
        />
        <div className="actions">
          <button type="button" className="btn btn--secondary" onClick={onClose}>
            Annuler
          </button>
          <button type="submit" className="btn" disabled={pending}>
            {user ? 'Enregistrer' : 'Créer le compte'}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
