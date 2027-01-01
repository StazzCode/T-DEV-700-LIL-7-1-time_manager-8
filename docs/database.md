# Base de données

PostgreSQL hébergé sur Neon en production, dans un conteneur en développement. Les mots de passe hachés, sessions et jetons sont gérés par Better Auth dans les tables `Account`, `Session` et `Verification` de la même base : elles n'apparaissent pas dans ce schéma. La table `users` porte à la fois le profil métier et l'identité utilisée par Better Auth.

## Modèle

```mermaid
erDiagram
  USERS ||--o{ TEAM_MEMBERS : "est membre"
  TEAMS ||--o{ TEAM_MEMBERS : "regroupe"
  USERS ||--o{ TEAMS : "manage"
  USERS ||--o{ TIME_ENTRIES : "pointe"
  USERS ||--o{ WORK_SCHEDULES : "a un planning"
  TIME_ENTRIES |o--o{ CORRECTION_REQUESTS : "corrigée par"
  USERS ||--o{ CORRECTION_REQUESTS : "demande"
  USERS |o--o{ CORRECTION_REQUESTS : "valide"
  USERS |o--o{ AUDIT_LOGS : "agit"

  USERS {
    uuid id PK
    varchar email UK "minuscules"
    varchar first_name
    varchar last_name
    varchar phone
    user_role role "employee ou manager"
    numeric weekly_hours "35 par défaut"
    timestamptz deleted_at
  }
  TEAMS {
    uuid id PK
    varchar name UK
    text description
    uuid manager_id FK
  }
  TEAM_MEMBERS {
    uuid team_id PK, FK
    uuid user_id PK, FK
    timestamptz joined_at
  }
  TIME_ENTRIES {
    uuid id PK
    uuid user_id FK
    timestamptz clock_in
    timestamptz clock_out "NULL si en cours"
    entry_source source
    boolean verified "R-07, confirmé par un manager"
  }
  WORK_SCHEDULES {
    uuid id PK
    uuid user_id FK
    smallint weekday "1 = lundi"
    time start_time
    time end_time
  }
  CORRECTION_REQUESTS {
    uuid id PK
    uuid time_entry_id FK
    uuid requester_id FK
    timestamptz requested_clock_in
    timestamptz requested_clock_out
    timestamptz original_clock_in "horaires au moment de la demande"
    timestamptz original_clock_out
    boolean original_verified
    varchar reason
    correction_status status
    uuid reviewer_id FK
  }
  AUDIT_LOGS {
    bigint id PK
    uuid actor_id FK
    varchar action
    varchar entity
    uuid entity_id
    jsonb changes
  }
```

## Relations

| Relation | Suppression | Raison |
| --- | --- | --- |
| `users` N–N `teams` via `team_members` | CASCADE sur la jointure | Un employé peut être dans plusieurs équipes |
| `teams.manager_id` → `users` | RESTRICT | On ne supprime pas un manager qui a encore une équipe |
| `time_entries.user_id` → `users` | RESTRICT | Les pointages sont conservés (obligation légale) |
| `work_schedules.user_id` → `users` | CASCADE | Un créneau par jour de semaine |
| `correction_requests.time_entry_id` → `time_entries` | CASCADE | NULL = journée entièrement oubliée |
| `audit_logs.actor_id` → `users` | SET NULL | L'historique survit à l'acteur |

Les utilisateurs ne sont jamais supprimés physiquement. Supprimer un compte renseigne `deleted_at` et anonymise les données personnelles (RGPD).

## Contraintes

Le service valide déjà ces règles. La base les garantit aussi, y compris quand deux requêtes arrivent en même temps.

```sql
CREATE EXTENSION IF NOT EXISTS btree_gist;

-- R-01 : une seule session ouverte par employé
CREATE UNIQUE INDEX one_open_entry_per_user
  ON time_entries (user_id) WHERE clock_out IS NULL;

-- R-08 : les sessions d'un employé ne se chevauchent pas
ALTER TABLE time_entries ADD CONSTRAINT time_entries_no_overlap
  EXCLUDE USING gist (user_id WITH =, tstzrange(clock_in, clock_out, '[)') WITH &&);

ALTER TABLE time_entries ADD CONSTRAINT time_entries_order
  CHECK (clock_out IS NULL OR clock_out > clock_in);

ALTER TABLE users ADD CONSTRAINT users_email_lower CHECK (email = lower(email));
ALTER TABLE users ADD CONSTRAINT users_weekly_hours CHECK (weekly_hours BETWEEN 0 AND 48);

ALTER TABLE work_schedules ADD CONSTRAINT schedules_one_per_day UNIQUE (user_id, weekday);

ALTER TABLE correction_requests ADD CONSTRAINT corrections_review
  CHECK ((status = 'pending') = (reviewer_id IS NULL));

CREATE INDEX time_entries_user_clock_in ON time_entries (user_id, clock_in DESC);
CREATE INDEX team_members_user ON team_members (user_id);
```

Déclarés dans `contract.prisma` : `one_open_entry_per_user`, `time_entries_order` et l'index `(userId, clockIn)` sur `TimeEntry` ; `corrections_review` et `one_pending_correction_per_entry` (une seule demande en attente par pointage) sur `CorrectionRequest`.

La contrainte `EXCLUDE` (R-08) n'est pas créée : le contrat Prisma 8 ne sait pas la décrire. Un pointage normal prend l'heure du serveur et ne peut pas chevaucher le précédent. Les seules écritures à horaires choisis (saisie et correction) passent par `src/time-entries/entry-writer.ts`, qui verrouille la ligne de l'utilisateur (`SELECT … FOR UPDATE`) avant de chercher un chevauchement. Un test e2e envoie plusieurs saisies identiques en même temps et vérifie qu'une seule passe.

La base ne vérifie pas que `teams.manager_id` désigne un utilisateur de rôle `manager` : ce contrôle est fait dans le service teams.

## Déployer un changement de contrat

À faire sur chaque base Neon **avant** de déployer le code qui utilise les nouvelles colonnes (par exemple `TimeEntry.verified`).

1. Vérifier qu'aucune personne n'a deux sessions ouvertes, sinon l'index de R-01 ne peut pas être créé :

   ```sql
   SELECT "userId", count(*) FROM "TimeEntry" WHERE "clockOut" IS NULL GROUP BY 1 HAVING count(*) > 1;
   ```

2. Depuis `backend/`, avec l'URL **directe** : `npx prisma db update --dry-run` affiche le plan, puis `npx prisma db update --confirm <base>` l'applique.
3. `npx prisma db verify` doit réussir.
4. Commiter `migrations/app/refs/db.json` et le nouveau dossier de `migrations/snapshots/`. Ils décrivent l'état réel de la base partagée : ne pas les commiter avant l'étape 2.

## Connexion à Neon

| Variable | Usage |
| --- | --- |
| `DATABASE_URL` | Lue par l'application et par le CLI Prisma. URL poolée pour l'application. |

Les migrations ne passent pas par le pooler : pour les lancer, remplacer `DATABASE_URL` par l'URL directe le temps de la commande.

```bash
cd backend
DATABASE_URL="$(neon connection-string develop --project-id small-moon-01415420)" npx prisma db verify
```

La branche `develop` est partagée. Ne pas y lancer `prisma db init` ou `db update` depuis une branche Git dont le contrat est en retard : la base serait re-signée avec l'ancien contrat, et `db verify` échouerait pour les autres. Compose ne lance `db init` que sur la base locale.
