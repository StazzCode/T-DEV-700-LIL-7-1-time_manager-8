// Phrase d'accroche de la page de connexion : dépend du jour et de l'heure, pas du hasard,
// pour que l'affichage soit prévisible (et testable).
export function greeting(now: Date): string {
  const day = now.getDay() // 0 = dimanche … 6 = samedi
  const hour = now.getHours()

  if (day === 0 || day === 6) return 'Vous travaillez ce week-end ? Respect. Gardez un œil sur les 48 h.'
  if (hour < 6) return 'Il est tard (ou très tôt). Pensez aux 11 h de repos.'
  if (day === 1 && hour < 12) return 'Lundi matin. Un café, puis on pointe.'
  if (day === 5 && hour >= 14) return 'Vendredi après-midi : la ligne d’arrivée est en vue.'
  if (hour < 12) return 'Bonjour ! Une nouvelle journée à pointer.'
  if (hour < 14) return 'Bon appétit si ce n’est pas déjà fait.'
  if (hour < 18) return 'Bon après-midi. Le plus dur est derrière vous.'
  return 'Bonsoir. Dernière ligne droite avant la déconnexion.'
}
