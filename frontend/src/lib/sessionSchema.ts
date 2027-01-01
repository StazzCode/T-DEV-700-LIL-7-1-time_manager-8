import { z } from 'zod'
import { fromLocalInput } from './paris'

/** Arrivée et sortie sont des valeurs de champs `datetime-local`, à l'heure de Paris. */
export const sessionSchema = z
  .object({
    clockIn: z.string().min(1, 'Indiquez l’heure d’arrivée.'),
    clockOut: z.string().min(1, 'Indiquez l’heure de sortie.'),
    reason: z.string().trim().min(1, 'Indiquez un motif.').max(500, 'Le motif est limité à 500 caractères.'),
  })
  .refine((v) => !v.clockIn || !v.clockOut || v.clockOut > v.clockIn, {
    path: ['clockOut'],
    message: 'La sortie doit être après l’arrivée.',
  })
  .refine((v) => !v.clockOut || Date.parse(fromLocalInput(v.clockOut)) <= Date.now(), {
    path: ['clockOut'],
    message: 'La sortie ne peut pas être dans le futur.',
  })

export type SessionValues = z.infer<typeof sessionSchema>
