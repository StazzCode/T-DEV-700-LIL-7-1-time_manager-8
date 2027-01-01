# Time Manager

Monorepo : `backend/` (NestJS + Prisma), `frontend/` (React + Vite) et `proxy/` (Caddy, seul point d'entrée).
Base de données : PostgreSQL en conteneur en dev, [Neon](https://console.neon.tech/app/projects/small-moon-01415420/branches/br-orange-brook-b1mtti52) en production. Détails dans [docs/](docs/architecture.md).

## Prérequis

- Docker + Docker Compose v2 (ou `podman compose`)
- Hors conteneurs : Node 24 et npm 11 (`npm ci` échoue avec npm 10)

## Lancer le projet

```bash
cp backend/.env.example backend/.env   # puis remplir BETTER_AUTH_SECRET (voir ci-dessous)
docker compose up --build
```

Puis, une fois le backend démarré, charger les données de démo depuis un second terminal :

```bash
docker compose exec backend npm run seed
```

| Service  | URL                          |
| -------- | ---------------------------- |
| Frontend | http://localhost:8080        |
| API      | http://localhost:8080/api/v1 |

Au démarrage, le backend applique le contrat Prisma à la base locale (`prisma db init`, ajouts seulement).

Le code est monté en volume : les modifications sont rechargées à chaud (hot reload), sans rebuild.

## Variables d'environnement (`backend/.env`)

| Variable              | Rôle                                                     |
| --------------------- | -------------------------------------------------------- |
| `DATABASE_URL`        | Base locale `db` par défaut. Pour Neon : URL poolée de la branche `develop` |
| `BETTER_AUTH_SECRET`  | Signe les cookies de session (voir Secrets)              |
| `BETTER_AUTH_URL`     | Origine utilisée par le navigateur : `http://localhost:8080` en dev |

`.env` n'est jamais commité : ne modifier que `.env.example` pour documenter une nouvelle variable.

### Secrets

- **En développement**, chacun génère son propre secret : `openssl rand -base64 32`, à coller dans `BETTER_AUTH_SECRET`. Ne pas le partager, même si plusieurs personnes utilisent la même branche Neon : les sessions sont en base et chaque cookie n'est vérifié que par le backend de son propriétaire.
- **En staging / production**, un secret unique par environnement, stocké dans les secrets de l'hébergeur (ou le futur `.env.prod`). Jamais dans Git, jamais par chat ou email, jamais réutilisé depuis le dev.
- **Changer un secret** déconnecte tous les utilisateurs de cet environnement. C'est sans risque, et c'est la marche à suivre si un secret fuite.
- Si une option Better Auth qui chiffre des données en base avec le secret est activée un jour, toutes les personnes qui partagent une même branche Neon devront utiliser le même secret.

## Commandes utiles

```bash
docker compose up -d                  # lancer en arrière-plan
docker compose logs -f backend        # suivre les logs d'un service
docker compose exec backend sh        # shell dans un conteneur
docker compose exec backend npm run seed  # données de démo (2 équipes, 22 utilisateurs, 4 semaines de pointages)
docker compose exec db psql -U timemanager   # console SQL
docker compose down                   # arrêter et supprimer les conteneurs
docker compose down -v                # idem, et effacer la base locale

# Après un changement de package.json / package-lock.json
docker compose up --build -V          # -V : recrée le volume node_modules

# Tests / lint backend
docker compose exec backend npm test
docker compose exec backend npm run lint
# Crée puis supprime ses propres utilisateurs dans la base configurée
docker compose exec backend npm run test:e2e
docker compose exec backend npm run test:cov   # unitaires + e2e, seuils : 80 % lignes, 70 % branches
```

## Logs

Tous les conteneurs écrivent sur la sortie standard, avec une rotation à 3 fichiers de 10 Mo par conteneur, en dev comme en production.

| Environnement | Format des logs du backend |
| --- | --- |
| Développement | Lignes lisibles (`pino-pretty`) |
| Production (`NODE_ENV=production`) | Une ligne JSON par événement : `level`, `time`, `message`, `context` |

- Chaque requête sous `/api/v1`, connexion comprise, donne une ligne avec son identifiant, sa méthode, son chemin, son statut et sa durée. Niveau `info`, `warn` pour un 4xx, `error` pour un 5xx. Une erreur inattendue ajoute une ligne avec sa pile d'appels.
- Ni cookie, ni en-tête, ni corps, ni paramètre d'URL ne sont écrits : ils peuvent contenir des secrets ou des données personnelles. Le détail des erreurs PostgreSQL est retiré pour la même raison.
- Exception : sur une panne de la base, Better Auth écrit aussi l'erreur en texte brut, en plus de la ligne JSON.
- `LOG_LEVEL` change le niveau (`debug`, `info`, `warn`, `error`, `silent`), `info` par défaut.
- Dans un service, utiliser le `Logger` de `@nestjs/common` : `private readonly logger = new Logger(MonService.name)`.

```bash
docker compose -f docker-compose.prod.yml logs --no-log-prefix backend | jq -R 'fromjson? | select(.level == "error")'
```

## Commits

Format `<type>(scope): message` (ou `type(scope): message`), vérifié par commitlint en local et en CI. Pour activer le hook, une seule fois à la racine : `npm ci`.

## Dépannage

- **Port déjà utilisé** : libérer 8080 ou modifier le mapping `ports` dans `docker-compose.yml`.
- **Module introuvable après `git pull`** : `docker compose up --build -V` (le `node_modules` du conteneur est un volume anonyme).
- **Le backend ne démarre pas** : vérifier que `backend/.env` existe et contient `BETTER_AUTH_SECRET`, puis lire `docker compose logs backend`.
- **Contrat Prisma incompatible avec la base locale** (après un changement de branche) : `docker compose down -v`, puis relancer et refaire le seed.

## Miroir de la CI

Les crédits GitHub Actions de l'organisation sont épuisés. La CI tourne donc sur un miroir personnel : [StazzCode/T-DEV-700-LIL-7-1-time_manager-8](https://github.com/StazzCode/T-DEV-700-LIL-7-1-time_manager-8). Le dépôt de l'organisation reste la référence, le miroir ne sert qu'à exécuter la CI.

Pour qu'un `git push` mette à jour les deux dépôts, configurer `origin` une seule fois :

```bash
git remote set-url --add --push origin https://github.com/EpitechMscProPromo2028/T-DEV-700-LIL-7-1-time_manager-8.git
git remote set-url --add --push origin https://github.com/StazzCode/T-DEV-700-LIL-7-1-time_manager-8.git
git remote -v   # origin doit apparaître en fetch (org) et en push (org + miroir)
```

- Il faut un accès en écriture au miroir (à demander à StazzCode, Settings > Collaborators). Sans lui, le push vers le miroir est refusé, mais celui vers l'organisation est déjà passé.
- Les checks de la PR sur l'organisation restent en échec : lire le résultat de la CI dans l'onglet Actions du miroir.
- Un merge fait depuis l'interface GitHub de l'organisation n'est pas répercuté sur le miroir. Après un merge : `git pull`, puis `git push`.
- Le miroir est public : aucun secret dans le code ni dans l'historique.

## Production

```bash
cp .env.example .env   # IMAGE_TAG, SITE_ADDRESS, DATABASE_URL (Neon `production`), secret et URL Better Auth
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

Le serveur n'a besoin que de `docker-compose.prod.yml`, `proxy/Caddyfile.prod` et `.env`. Il ne construit rien : la CI du miroir publie sur GHCR les images qu'elle a testées et scannées (`ghcr.io/stazzcode/time-manager-backend` et `-frontend`, en amd64).

| Déclencheur sur le miroir | Tag des images |
| --- | --- |
| Push sur `main` | SHA complet du commit |
| Tag Git `v1.2.3` | `v1.2.3` |

- **Revenir en arrière** : remettre l'ancien `IMAGE_TAG`, puis `pull` et `up -d`. Le schéma de la base, lui, ne revient pas en arrière.
- **Accès aux images** : un paquet GHCR est privé à sa création. Le passer en public (Package settings), ou lancer `docker login ghcr.io` sur le serveur avec un jeton limité à `read:packages`.
- **Tester la prod en local** : construire les deux images avec le tag `local`, puis mettre `IMAGE_TAG=local`.

```bash
docker build --target prod -t ghcr.io/stazzcode/time-manager-backend:local ./backend
docker build --target prod -t ghcr.io/stazzcode/time-manager-frontend:local ./frontend
```

Seul le proxy est exposé (80 et 443). `SITE_ADDRESS=exemple.fr` active le HTTPS automatique, vide = HTTP seul. Le schéma n'est pas appliqué automatiquement en production.

## Contrôles de sécurité en CI

| Contrôle | Portée | Exceptions |
| --- | --- | --- |
| gitleaks | Secrets, tout l'historique Git | `.gitleaksignore` |
| npm audit | Dépendances de production, niveau high et plus | aucune |
| Trivy | Images de production, high et critical corrigeables | `.trivyignore.yaml`, avec date d'expiration |
| hadolint | Dockerfiles | aucune |
| CodeQL | Code TypeScript et workflows | onglet Security du miroir |
