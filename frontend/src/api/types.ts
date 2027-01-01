// Formes communes de l'API. Elles suivent le contrat écrit avec le backend.

export type RoleName = 'employee' | 'manager'

/** Erreur NestJS. `message` : phrase affichable, sauf en 400 de validation (liste technique, en anglais). */
export interface ApiProblem {
  statusCode?: number
  message?: string | string[]
  error?: string
}
