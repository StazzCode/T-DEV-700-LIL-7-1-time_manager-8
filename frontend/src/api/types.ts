// PROVISOIRE : à remplacer par les types générés depuis l'OpenAPI du backend
// (`npm run api:types` une fois Swagger exposé). Ne pas en ajouter d'autres à la main.

export type RoleName = 'employee' | 'manager'

// RFC 9457 (application/problem+json)
export interface ProblemDetails {
  title?: string
  status?: number
  detail?: string
  message?: string
}
