# 002 · Neon pour la base de données, Better Auth pour l'authentification

**Statut :** adoptée. Remplace la version initiale, qui déléguait l'authentification à Neon Auth. La connexion Microsoft reste à configurer.

## Contexte

L'application a besoin d'une base PostgreSQL fiable, de sauvegardes et d'une authentification par email / mot de passe et compte Microsoft. Le client est soumis au RGPD.

## Décision

- Base PostgreSQL hébergée sur Neon : branche `production` pour la production, branche `develop` partagée par l'équipe.
- En développement, un conteneur PostgreSQL local par défaut (service `db` de Compose). La branche Neon `develop` reste utilisable en changeant `DATABASE_URL`.
- Authentification gérée par Better Auth, dans le backend (`backend/src/auth/auth.ts`). Les comptes et les sessions sont dans notre base, sur la table `User`.

## Raisons

- Pas de serveur de base à administrer en production : sauvegardes et restauration à un instant donné incluses.
- Branches de base : tester une migration sur une copie des données avant la production.
- Base locale en dev : chacun a ses données, sans réseau ni risque de casser le schéma des autres.
- Better Auth gère l'email / mot de passe et Microsoft. Le guide OAuth de Neon Auth, lui, ne listait que Google, GitHub et Vercel, alors que le sujet impose Microsoft.
- Le hachage des mots de passe et les sessions restent le travail d'une bibliothèque, pas de notre code.

## Alternatives écartées

- Neon Auth : Microsoft absent des fournisseurs documentés. Désactivé dans `backend/neon.ts` (`auth: false`).
- Conteneur PostgreSQL en production : sauvegardes et mises à jour à notre charge.
- Authentification maison (JWT + argon2) : plus de code sensible à écrire et à tester.

## Connexion Microsoft (à faire)

Un compte Microsoft se lie à un utilisateur par les claims `oid` et `tid`, jamais par l'email seul : l'email d'un compte Entra ID peut être modifié par son titulaire. Seuls les comptes du tenant de l'entreprise sont acceptés. Sans utilisateur correspondant, la connexion est refusée : les comptes sont créés par les managers, l'inscription publique est désactivée (`disableSignUp`).

## Conséquences

- Les sessions sont des cookies signés avec `BETTER_AUTH_SECRET` : un secret par environnement, à protéger (voir le [README](../../README.md#secrets)).
- Une session est vérifiée en base à chaque requête authentifiée : elle peut être révoquée immédiatement.
- Neon suspend la base après inactivité : la première requête suivante est plus lente. Le healthcheck de production teste seulement le port, pour ne pas réveiller la base.
- Le projet Neon est en région Union européenne (`aws-eu-central-1`, RGPD).
- La CI lance ses tests sur un conteneur PostgreSQL, sans accès à Neon.
