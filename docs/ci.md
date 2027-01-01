# Intégration continue

Le pipeline est décrit dans [`.github/workflows/ci.yml`](../.github/workflows/ci.yml). Il tourne sur le [miroir](https://github.com/StazzCode/T-DEV-700-LIL-7-1-time_manager-8/actions) à chaque pull request, et à chaque push sur `develop`, `main` ou un tag `v*`.

```mermaid
flowchart LR
  C["commitlint<br/>PR seulement"]
  B["backend<br/>lint, types, contrat, tests, build, audit"]
  F["frontend<br/>lint, tests, build, audit"]
  W["workflows<br/>actionlint"]
  S["secrets<br/>gitleaks"]
  Q["codeql"]
  D["docker<br/>hadolint, build, Trivy"]
  K["smoke<br/>images de production"]
  P["publish<br/>GHCR, main et tags v*"]
  D --> K
  B --> P
  F --> P
  W --> P
  S --> P
  Q --> P
  K --> P
```

`publish` ne part que si tous les jobs qui le précèdent sont verts : une image publiée a été testée, scannée et démarrée.

Sur `develop`, rien n'est publié. Les artefacts d'image ne servent qu'à passer du job `docker` au job `smoke` et expirent après un jour.

## Ce que chaque job garantit

| Job | La CI échoue si |
| --- | --- |
| `commitlint` | Un message de commit ne suit pas le format |
| `backend` | Le lint, les types, un test unitaire ou e2e, le build ou `npm audit` échoue, si la couverture passe sous 80 % des lignes ou 70 % des branches, ou si `contract.json` n'a pas été régénéré |
| `frontend` | Le lint, les types, un test, le build ou `npm audit` échoue |
| `workflows` | Un workflow contient une erreur de syntaxe, d'expression ou de shell |
| `secrets` | Un secret apparaît dans l'historique Git |
| `codeql` | L'analyse statique ne se termine pas. Les alertes sont dans l'onglet Security |
| `docker` | Un Dockerfile est incorrect, ou une image contient une faille high ou critical corrigeable |
| `smoke` | Les images de production ne démarrent pas ensemble, ou le parcours connexion puis API ne répond pas derrière le proxy |

## Niveaux de test

| Niveau | Où | Ce qu'il vérifie |
| --- | --- | --- |
| Unitaire | `backend/src/**/*.spec.ts` | Règles de calcul du temps, sans base |
| E2E API | `backend/test/*.e2e-spec.ts` | Routes, rôles et sessions, avec un vrai PostgreSQL |
| Frontend | `frontend/src/**/*.test.tsx` | Composants et écrans, lancés dès que le script `test:cov` existe |
| Smoke | `scripts/smoke.sh` | Images de production, proxy compris |

La couverture est affichée dans le résumé de chaque exécution, et le rapport HTML est joint en artefact (`backend-coverage`, `frontend-coverage`).

## Parties non couvertes par les tests

| Partie | Pourquoi | Ce qui la protège quand même |
| --- | --- | --- |
| `backend/src/main.ts` | Point d'entrée : il ne fait qu'assembler l'application et écouter un port | Exécuté pour de vrai par `smoke` |
| `backend/src/prisma/contract.*` | Fichiers générés par Prisma, exclus de la mesure | Comparés au contrat source par `backend` |
| `backend/src/prisma/seed.ts` | Données de démonstration, refusées en production, exclues de la mesure | Exécuté par `smoke` |
| Better Auth, NestJS, Prisma | Bibliothèques testées par leurs auteurs | Notre configuration (inscription fermée, rôles, 401 et 403) est testée en e2e |
| HTTPS automatique de Caddy | Demande un vrai nom de domaine | À vérifier après chaque déploiement |
| Montée en charge | Hors du périmètre du projet | Aucune |

Une nouvelle partie volontairement non testée s'ajoute à ce tableau dans la même PR.

## Montrer la CI en soutenance

Scénario : une modification casse une règle métier, la CI la bloque, la correction la débloque. Prévoir environ deux minutes par exécution, donc ouvrir la PR avant de commencer la présentation de cette partie.

1. Créer une branche et passer la tolérance de retard (R-09) de 5 à 15 minutes :

   ```bash
   git switch develop && git pull && git switch -c demo/ci
   sed -i.bak 's/LATE_TOLERANCE_MINUTES = 5/LATE_TOLERANCE_MINUTES = 15/' backend/src/reports/calc/time-calc.ts && rm backend/src/reports/calc/time-calc.ts.bak
   git commit -am "<feat>(reports): allow 15 minutes of lateness"
   git push -u origin demo/ci
   ```

2. Ouvrir la PR sur le miroir. Le job `backend` échoue : le test de la règle R-09 attend 5 minutes. Montrer le nom du test et l'écart dans les logs.
3. Annuler la modification : `git revert --no-edit HEAD`. Le message généré par Git est accepté par commitlint. Puis `git push`.
4. La CI repasse au vert. Montrer le résumé (couverture) et l'artefact du rapport.
5. Fermer la PR sans la merger et supprimer la branche.

À avoir sous la main en cas de coupure réseau : des captures des deux exécutions.
