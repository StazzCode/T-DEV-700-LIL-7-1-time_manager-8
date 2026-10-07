/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** URL de Neon Auth (Neon Console > Auth), fournie par docker-compose via NEON_AUTH_URL. */
  readonly VITE_NEON_AUTH_URL?: string
}
