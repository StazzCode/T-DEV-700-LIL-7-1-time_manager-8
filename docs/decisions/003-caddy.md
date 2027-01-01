# 003 · Caddy comme serveur web et reverse proxy

**Statut :** adoptée, remplace nginx

## Contexte

Il faut servir le build React, rediriger `/api` vers le backend et exposer l'application en HTTPS.

## Décision

Un service `proxy` séparé dans Docker Compose, seul service exposé, en dev comme en production :

| Environnement | Configuration | Ports |
| --- | --- | --- |
| Dev | `proxy/Caddyfile.dev` | 8080 |
| Production | `proxy/Caddyfile.prod` | 80 et 443, HTTPS si `SITE_ADDRESS` est renseigné |

L'image de production du frontend embarque aussi Caddy (`frontend/Caddyfile`), mais seulement pour servir le build statique sur le port interne 8080.

## Raisons

- HTTPS automatique (Let's Encrypt) dès qu'on renseigne un nom de domaine.
- Configuration en quelques lignes, plus courte que l'équivalent nginx + certbot.
- Front et API sur la même origine, en dev comme en production : pas de CORS et des cookies identiques.
- Le proxy ne dépend plus de l'image frontend : changer un domaine ou une route ne demande aucun rebuild.

## Alternative écartée

nginx : plus répandu, mais certificats et renouvellement à gérer à part.

## Conséquences

- Deux Caddy en production, un pour le proxy et un pour les fichiers statiques : un conteneur de plus, mais chacun a un seul rôle.
- Les certificats sont dans le volume `caddy_data` : ne pas le supprimer, Let's Encrypt limite les demandes.
