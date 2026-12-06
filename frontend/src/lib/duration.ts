// Formatage des durées et des heures pour l'affichage (français).

const TIME = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit' })

/** 450 → « 7 h 30 ». Les minutes sont toujours sur deux chiffres. */
export function formatMinutes(total: number): string {
  const safe = Math.max(0, Math.round(total))
  const hours = Math.floor(safe / 60)
  const minutes = safe % 60
  return `${hours} h ${String(minutes).padStart(2, '0')}`
}

/** Heure locale d'un instant ISO → « 09:12 ». */
export function formatTime(iso: string): string {
  return TIME.format(new Date(iso))
}

/** Durée écoulée en millisecondes → « 02:05:09 ». */
export function formatElapsed(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000))
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`
}

const DAY = new Intl.DateTimeFormat('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

/** Jour d'un instant ISO → « lundi 6 octobre ». */
export function formatDay(iso: string): string {
  return DAY.format(new Date(iso))
}
