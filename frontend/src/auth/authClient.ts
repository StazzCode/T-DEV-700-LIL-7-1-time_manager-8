import { createAuthClient } from '@neondatabase/neon-js/auth'

// docker-compose passe NEON_AUTH_URL au conteneur sous le nom VITE_NEON_AUTH_URL.
// Sans cette variable, on n'initialise pas le client : l'appli s'affiche quand même
// et la page de connexion explique ce qui manque, au lieu d'un écran blanc.
const url = import.meta.env.VITE_NEON_AUTH_URL

export const authClient = url ? createAuthClient(url) : null
