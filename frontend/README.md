# Front TimeManager

React 19, TypeScript et Vite. Aucune bibliothèque d'interface : des composants maison et du CSS, avec les couleurs et espacements dans `src/styles/tokens.css`.

## Organisation

| Dossier | Contenu |
| --- | --- |
| `src/api` | Un fichier par ressource de l'API, au-dessus de `client.ts` (erreurs lisibles, session expirée) |
| `src/auth` | Session Better Auth et gardes des pages. Elles servent au confort : le backend revérifie chaque requête |
| `src/components` | Composants partagés |
| `src/pages` | Une page par adresse. Les pages manager sont chargées à la demande (`managerPages.ts`) |
| `src/lib` | Dates à l'heure de Paris, durées, indicateurs, hooks |
| `src/test` | Faux backend, rendu d'une page comme manager, règles d'accessibilité |

## Commandes

```bash
npm ci               # Node 24 et npm 11
npm run dev          # http://localhost:5173, /api envoyé à http://localhost:3000 (variable API_URL pour changer)
npm run lint
npm run build        # vérifie aussi les types
npm test
npm run test:cov     # rapport dans coverage/, seuils : 90 % lignes, 80 % branches
```

## Tests

- Le faux backend (`src/test/mockApi.ts`) remplace `fetch` : les tests vérifient les adresses et les corps envoyés, pas seulement l'écran.
- `src/routes.test.tsx` ouvre chaque adresse, vérifie son titre, les règles axe-core et le refus des pages manager à un employé.

Hors de portée de ces tests, car jsdom ne dessine rien :

- les contrastes, les tailles et la mise en page sur téléphone ;
- l'animation du personnage de la page de connexion ;
- le vrai backend. Ces points ont été vérifiés dans Chromium, voir `docs/accessibility.md` pour l'accessibilité.
