# API

Routes de l'API, avec leurs entrées et leurs sorties. Une PR qui change une route met ce fichier à jour.

## Conventions

- Préfixe `/api/v1`, même origine que le front. Session = cookie Better Auth, rien à envoyer en plus.
- JSON. Identifiants = UUID (un id mal formé renvoie `400`).
- **Instants** : ISO 8601 UTC (`2027-01-04T08:00:00.000Z`). **Jours** : `YYYY-MM-DD`, heure de Paris. **Semaines** : `2027-W01`. `from` et `to` sont des jours, **bornes incluses**.
- **Durées** : toujours en minutes entières.
- **Listes** : `{ "data": [...], "meta": { "page": 1, "pageSize": 20, "total": 42 } }`. Query `page` ≥ 1 (défaut 1), `pageSize` 1 à 100 (défaut 20).
- Champs inconnus dans un corps : ignorés.

### Erreurs

`{ "statusCode": 409, "message": "Vous avez déjà une session en cours.", "error": "Conflict" }`

`message` est une phrase en français affichable, sauf en `400` de validation où c'est un **tableau** de chaînes techniques en anglais.

| Code | Sens |
|---|---|
| 400 | Entrée invalide |
| 401 | Pas de session |
| 403 | Rôle insuffisant, ou personne / équipe hors de son périmètre |
| 404 | Ressource absente |
| 409 | Conflit métier (R-01, R-02, doublon, chevauchement, demande déjà traitée) |

### Rôles et périmètre

Deux rôles : `employee` et `manager` (`user.role` dans la session).

- Un **manager** gère tous les comptes (annuaire complet, nécessaire pour composer une équipe), mais ne voit les **pointages, corrections et rapports que des membres des équipes qu'il dirige**.
- Un manager ne modifie que ses propres équipes.
- Un **employé** voit ses propres données et l'identité des personnes de ses équipes (membres et manager).

## Auth (Better Auth)

| Route | Corps | Réponse |
|---|---|---|
| `POST /auth/sign-in/email` | `{ email, password }` | `200` + cookie, `401` si refusé |
| `POST /auth/sign-out` | `{}` | `200` |
| `GET /auth/get-session` | | `{ session, user }` ou `null` |
| `POST /auth/change-password` | `{ currentPassword, newPassword, revokeOtherSessions? }` | `200` |

`user` : `id, email, name, firstName, lastName, role, weeklyHours`. Inscription publique fermée.

## Users

```ts
UserSummary = { id, email, firstName, lastName, role }
User = UserSummary & { phone: string | null, weeklyHours: number, createdAt }
```

| Route | Accès | Détail |
|---|---|---|
| `GET /users?page&pageSize&q` | tous | Manager : tous les comptes actifs (`User`). Employé : lui-même et les personnes de ses équipes (`UserSummary`). `q` cherche dans prénom, nom, email. Tri nom, prénom. |
| `GET /users/:id` | tous | `User` pour un manager ou pour soi, sinon `UserSummary`. `403` hors périmètre employé. |
| `POST /users` | manager | `{ email, firstName, lastName, phone?, role?, weeklyHours? }` → `201 User & { temporaryPassword }` |
| `PATCH /users/:id` | manager | `{ firstName?, lastName?, phone?, role?, weeklyHours? }` → `User`. `409` si on rétrograde un manager qui dirige encore une équipe, ou si on change son propre rôle. |
| `DELETE /users/:id` | manager | Suppression logique + anonymisation RGPD → `{ id, deletedAt }`. `409` sur soi-même, sur un manager qui dirige encore une équipe ou sur une personne encore pointée. |
| `POST /users/:id/reset-password` | manager | → `{ temporaryPassword }`, ferme les sessions de la personne. `403` sur un autre manager ou sur soi. |

**Premier mot de passe** : généré par le serveur et renvoyé **une seule fois** dans `temporaryPassword` (rien n'est envoyé par email). Le front l'affiche au manager avec un bouton copier ; la personne le change ensuite avec `/auth/change-password`.

`role` : `employee` (défaut) ou `manager`. `weeklyHours` : 0 à 48, défaut 35.

## Teams

```ts
Team = { id, name, description: string | null, manager: UserSummary, memberCount: number, createdAt }
TeamDetail = Team & { members: (UserSummary & { joinedAt })[] }
```

| Route | Accès | Détail |
|---|---|---|
| `GET /teams?page&pageSize` | tous | Équipes qu'on dirige ou dont on est membre. Tri par nom. |
| `GET /teams/:id` | tous | `TeamDetail`. `403` si on n'en fait pas partie. |
| `POST /teams` | manager | `{ name, description?, managerId? }` (défaut : soi) → `201 TeamDetail`. `409` nom pris, `400` si `managerId` n'est pas un manager. |
| `PATCH /teams/:id` | son manager | `{ name?, description?, managerId? }` → `TeamDetail` |
| `DELETE /teams/:id` | son manager | `204` |
| `POST /teams/:id/members` | son manager | `{ userId }` → `201 TeamDetail`. `409` si déjà membre ou si c'est le manager de l'équipe. |
| `DELETE /teams/:id/members/:userId` | son manager | `204`, `404` si pas membre |

## Pointage

```ts
TimeEntry = { id, clockIn, clockOut: string | null, source: 'web'|'mobile'|'device'|'correction',
              durationMinutes: number | null, suspicious: boolean, verified: boolean }
```

| Route | Accès | Détail |
|---|---|---|
| `POST /time-entries/clock-in` | tous | Sans corps → `201 TimeEntry`, `409` si session ouverte (R-01) |
| `POST /time-entries/clock-out` | tous | Sans corps → `200 TimeEntry`, `409` si aucune session (R-02) |
| `GET /time-entries/current` | tous | `{ openEntry: TimeEntry \| null, todayMinutes, weekMinutes }` |
| `GET /me/time-entries?page&pageSize` | tous | Liste de `TimeEntry`, récent d'abord |

## Pointages d'équipe (manager)

`TeamEntry = TimeEntry & { user: UserSummary }`

| Route | Détail |
|---|---|
| `GET /time-entries?userId&teamId&from&to&page&pageSize` | Liste de `TeamEntry` des membres de ses équipes. Filtres tous optionnels. |
| `POST /time-entries` | `{ userId, clockIn, clockOut, reason }` → `201 TeamEntry` : saisie d'un pointage oublié. |
| `PATCH /time-entries/:id` | `{ clockIn, clockOut, reason }` → `TeamEntry` : correction directe. |
| `PATCH /time-entries/:id/verify` | Sans corps → `TeamEntry` : confirme une session de plus de 12 h (R-07). `409` si elle est encore ouverte. |

Saisie et correction : `reason` obligatoire, inscrit au journal d'audit, `source` devient `correction`, `verified` devient `true`. `400` si départ ≤ arrivée, dans le futur ou plus de 24 h après, `409` si chevauchement (R-08).

## Corrections

```ts
Correction = { id, timeEntryId: string | null, requester: UserSummary,
               currentClockIn: string | null, currentClockOut: string | null,
               entryClockOut: string | null,
               requestedClockIn, requestedClockOut, reason,
               status: 'pending'|'approved'|'rejected',
               reviewer: UserSummary | null, reviewComment: string | null, reviewedAt: string | null, createdAt }
```

`currentClockIn` et `currentClockOut` : horaires du pointage **au moment de la demande**, conservés après validation. `null` tous les deux = pointage entièrement oublié. `entryClockOut` : départ du pointage **à l'instant de la lecture**. Différent de `currentClockOut` sur une demande en attente, il signale que la personne a pointé son départ depuis.

| Route | Accès | Détail |
|---|---|---|
| `POST /corrections` | tous | `{ timeEntryId?, requestedClockIn, requestedClockOut, reason }` → `201`. Sans `timeEntryId` = pointage entièrement oublié. `409` si une demande est déjà en attente sur ce pointage. |
| `GET /corrections?scope&status&page&pageSize` | tous | `scope=mine` (défaut) : les siennes. `scope=team` (manager) : celles de ses équipes. Récent d'abord. |
| `PATCH /corrections/:id` | manager de la personne | `{ status: 'approved'\|'rejected', reviewComment? }` → `Correction`. `409` si déjà traitée, si chevauchement, ou si un manager a corrigé ou confirmé le pointage depuis la demande. Personne ne valide sa propre demande (`403`). |

## Rapports

`from` et `to` vont ensemble ; absents = semaine ISO en cours. 366 jours au maximum.

| Route | Accès |
|---|---|
| `GET /reports/me?from&to` | tous |
| `GET /reports/users/:id?from&to` | soi, ou manager de la personne |
| `GET /reports/teams/:id?from&to` | manager de l'équipe |

```ts
Punctuality = { onTime: number, worked: number }   // taux = onTime / worked, absent si worked = 0
Alert = { rule: 'daily_max'|'weekly_max'|'daily_rest', period: string, minutes: number }

UserReport = {
  user: UserSummary, weeklyHours: number, from, to,
  totalMinutes: number,
  daily:  { date, minutes }[],                     // tous les jours de la période, 0 compris
  weekly: { week, minutes, contractGapMinutes: number | null, complete: boolean }[],
  punctuality: Punctuality, alerts: Alert[], suspiciousCount: number
}

TeamReport = {
  team: { id, name }, from, to,
  totalMinutes: number, averageDailyMinutes: number | null, averageWeeklyMinutes: number,   // R-13
  daily: { date, minutes }[],                      // somme de l'équipe
  punctuality: Punctuality, alertCount: number, suspiciousCount: number,
  members: { user: UserSummary, weeklyHours, totalMinutes, contractGapMinutes: number | null,
             punctuality, alerts: Alert[], suspiciousCount }[]
}
```

- `weekly` porte sur les semaines ISO **entières** qui touchent la période : la somme peut donc dépasser `totalMinutes`. `complete: false` = semaine non terminée, son écart n'est pas encore significatif. `contractGapMinutes: null` = semaine d'avant l'arrivée de la personne, ou celle de son arrivée en cours de semaine.
- `averageDailyMinutes` vaut `null` si la période n'a aucun jour ouvré (week-end).
- `contractGapMinutes` d'un membre = somme des écarts de ses semaines terminées, `null` s'il n'y en a aucune. Positif = heures supplémentaires.
- `suspiciousCount` = sessions de plus de 12 h non confirmées, exclues des totaux (R-07).
