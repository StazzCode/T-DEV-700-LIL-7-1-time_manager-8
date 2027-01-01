import { createAuthClient } from 'better-auth/client'
import { inferAdditionalFields } from 'better-auth/client/plugins'
import { API_BASE } from '../api/client'

// Le backend (backend/src/auth/auth.ts) utilise Better Auth avec `basePath: '/api/v1/auth'`.
// La session vit dans un cookie posé par le backend : le navigateur le renvoie tout seul à chaque
// requête vers la même origine (Vite en dev, Caddy en prod), donc rien à stocker ni à renouveler ici.
//
// `inferAdditionalFields` n'envoie rien au serveur : il apprend juste à TypeScript que l'utilisateur
// porte un champ `role` (déclaré côté backend dans `user.additionalFields`).
export const authClient = createAuthClient({
  baseURL: window.location.origin,
  basePath: `${API_BASE}/auth`,
  plugins: [inferAdditionalFields({ user: { role: { type: 'string' } } })],
})
