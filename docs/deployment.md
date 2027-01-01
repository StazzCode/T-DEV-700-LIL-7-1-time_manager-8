# Déploiement sur Railway

Deux versions en ligne, dans un même projet Railway `time-manager` :

| Environnement | Branche du miroir | Base Neon |
| --- | --- | --- |
| `dev` | `develop` | branche `develop` |
| `production` | `main` | branche `production` |

```mermaid
flowchart LR
  G["Push sur develop ou main"] --> C["CI du miroir"]
  C -->|"verte"| R["Railway construit les Dockerfiles"]
  U["Navigateur"] -->|"HTTPS"| P["proxy · Caddy"]
  P -->|"/"| F["frontend"]
  P -->|"/api"| B["backend"]
  B --> N[("Neon")]
```

Railway suit directement le miroir GitHub, sans workflow de déploiement ni jeton à stocker. Il attend que la CI du commit soit verte, puis ne redéploie que les services dont le dossier a changé. Si la construction ou le healthcheck échoue, l'ancienne version reste en ligne.

Prérequis : le compte Railway doit être relié à GitHub, et l'application GitHub de Railway doit avoir accès au miroir. Sans cela, aucun push ne déclenche de déploiement.

Seul `proxy` a un domaine public. Les services se mettent en veille après 5 à 10 minutes sans trafic : la première requête suivante prend quelques secondes.

## Modifier l'hébergement

Les services sont décrits dans [`.railway/railway.ts`](../.railway/railway.ts). Un changement de ce fichier n'est pas appliqué automatiquement :

```bash
npm ci
railway link --project time-manager --environment dev
railway config plan    # relire les changements
railway config apply
```

Refaire la même chose avec `--environment production`.

## Variables

| Variable du `backend` | Origine |
| --- | --- |
| `DATABASE_URL` | À saisir dans Railway, par environnement : URL poolée de la branche Neon |
| `BETTER_AUTH_SECRET` | Généré par Railway, différent dans chaque environnement |
| `BETTER_AUTH_URL` | Domaine public de `proxy` |

Aucune valeur secrète n'est dans le dépôt.

## Base de données

Le schéma n'est pas appliqué par le déploiement : l'image de production ne contient pas le CLI Prisma. Avant de merger un changement de `contract.prisma`, l'appliquer à la branche Neon visée (voir [database.md](database.md)).

Un changement de contrat s'applique avec l'URL directe de la branche Neon (sans `-pooler`), après avoir relu le plan affiché :

```bash
cd backend
DATABASE_URL="..." npx prisma db init --yes   # base vide seulement
DATABASE_URL="..." npx prisma db update       # base existante : lire le plan avant de confirmer
```

## Revenir en arrière

Dans Railway : service, onglet Deployments, menu de l'ancienne version, **Rollback**. Le schéma de la base, lui, ne revient pas en arrière.
