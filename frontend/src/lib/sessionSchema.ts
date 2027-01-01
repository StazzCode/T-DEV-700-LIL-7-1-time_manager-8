import { z } from 'zod'
import { fromLocalInput, toLocalInput } from './paris'

const DAY_MS = 24 * 3600_000

export interface SessionTimes {
  clockIn: string
  clockOut: string | null
}

/**
 * Valeur du champ → instant ISO. Un champ `datetime-local` n'a ni secondes ni fuseau : si l'heure n'a pas été
 * modifiée, on garde l'instant d'origine. Sinon la session pourrait déborder de quelques secondes sur la
 * précédente, ou changer d'une heure la nuit du passage à l'heure d'hiver.
 */
export function toInstant(value: string, original?: string | null): string {
  return original && toLocalInput(original) === value ? original : fromLocalInput(value)
}

/** Arrivée et sortie sont des valeurs de champs `datetime-local`, à l'heure de Paris. */
export function sessionSchema(initial?: SessionTimes) {
  const time = (missing: string, original?: string | null) =>
    z
      .string()
      .min(1, missing)
      // La nuit du passage à l'heure d'été, 02:30 n'existe pas.
      .refine((v) => !v || toLocalInput(toInstant(v, original)) === v, 'Cette heure n’existe pas ce jour-là.')

  return z
    .object({
      clockIn: time('Indiquez l’heure d’arrivée.', initial?.clockIn),
      clockOut: time('Indiquez l’heure de sortie.', initial?.clockOut),
      reason: z.string().trim().min(1, 'Indiquez un motif.').max(500, 'Le motif est limité à 500 caractères.'),
    })
    .superRefine((v, context) => {
      if (!v.clockOut) return
      const end = Date.parse(toInstant(v.clockOut, initial?.clockOut))
      const refuse = (message: string) => context.addIssue({ code: 'custom', path: ['clockOut'], message })
      if (end > Date.now()) refuse('La sortie ne peut pas être dans le futur.')
      if (!v.clockIn) return
      const length = end - Date.parse(toInstant(v.clockIn, initial?.clockIn))
      if (length <= 0) refuse('La sortie doit être après l’arrivée.')
      if (length > DAY_MS) refuse('Une session dure 24 h au maximum.')
    })
}

export type SessionValues = z.infer<ReturnType<typeof sessionSchema>>
