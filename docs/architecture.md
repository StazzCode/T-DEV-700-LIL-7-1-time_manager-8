# Architecture

Monorepo avec deux applications indépendantes :

- `backend/` : API REST NestJS (port 3000). Toute la logique métier est ici.
- `frontend/` : application web React + Vite. Elle ne parle qu'à l'API.

Un reverse proxy Caddy (`proxy/`) est le seul point d'entrée. L'authentification est gérée dans le backend par Better Auth. La base PostgreSQL est hébergée sur Neon en production, et dans un conteneur en développement. Le lancement est décrit dans le [README](../README.md).

## Développement

```mermaid
flowchart LR
  U["Navigateur"] -->|":8080"| P["proxy · Caddy"]
  P -->|"/"| F["frontend · Vite :5173"]
  P -->|"/api"| B["backend · NestJS + Better Auth :3000"]
  B --> D[("db · PostgreSQL 17")]
```

Le code est monté en volume dans les conteneurs : les modifications sont rechargées à chaud. La base n'est joignable que par le backend, sur un réseau interne.

## Production

```mermaid
flowchart LR
  U["Navigateur"] -->|"HTTPS :443"| P["proxy · Caddy"]
  P -->|"/"| F["frontend · build React :8080"]
  P -->|"/api"| B["backend · NestJS + Better Auth :3000"]
  B --> N[("Neon · branche production")]
```

- Seul `proxy` est exposé. L'image `frontend` (cible `prod`) sert uniquement le build React.
- Front et API partagent la même origine : pas de configuration CORS.
- Caddy active le HTTPS automatiquement quand `SITE_ADDRESS` contient le nom de domaine.

## Pointage d'arrivée

Flux le plus sensible : il ne doit jamais créer deux sessions ouvertes.

```mermaid
sequenceDiagram
  actor E as Employé
  participant F as Frontend
  participant B as Backend
  participant D as PostgreSQL
  E->>F: Clic sur Pointer mon arrivée
  F->>F: Désactive le bouton
  F->>B: POST /api/v1/time-entries/clock-in
  B->>D: INSERT time_entries (clock_in = now())
  alt Session déjà ouverte
    D-->>B: unique_violation
    B-->>F: 409 Conflict
  else OK
    D-->>B: ligne créée
    B-->>F: 201 Created
  end
```

Le backend ne fait pas de lecture avant l'insertion : c'est l'index unique partiel de la base qui tranche, même si deux requêtes arrivent en même temps (voir [database.md](database.md)).

## Organisation du backend

Un module NestJS par domaine :

| Dossier | Contenu |
| --- | --- |
| `src/prisma/` | Contrat Prisma et client de base de données |
| `src/audit/` | Journal d'audit, écrit dans la transaction du changement |
| `src/users/` | Utilisateurs, profil, suppression et anonymisation |
| `src/teams/` | Équipes et membres |
| `src/time-entries/` | Pointage, historique, saisie et correction par le manager |
| `src/corrections/` | Demandes de correction et leur validation |
| `src/audit/` | Écriture du journal d'audit |
| `src/common/` | Validation et pagination partagées |
| `src/reports/` | Résumés, moyennes, KPI |
| `src/reports/calc/` | Calculs purs, sans base ([business-rules.md](business-rules.md)) |

Les routes, leurs entrées et leurs sorties sont décrites dans [api.md](api.md).
