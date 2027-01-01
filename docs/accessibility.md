# Accessibilité du front

Objectif : WCAG 2.2, niveau AA.

## Ce qui est en place

| Sujet | Choix |
| --- | --- |
| Navigation | Un lien « Aller au contenu », une seule navigation. Sous 56 rem (896 px), elle passe dans un bouton « Menu » (popover natif : Échap ferme et rend le focus). |
| Changement de page | Le focus va sur le titre de la nouvelle page, ou sur le contenu tant que le titre charge. Le titre de l'onglet change aussi. |
| Fenêtres | `<dialog>` natif : focus enfermé, Échap, page inerte derrière. Le focus revient au bouton d'origine. |
| Formulaires | Étiquettes visibles, erreurs reliées au champ, `autocomplete` renseigné. |
| Graphique | Un seul arrêt de tabulation, flèches gauche et droite, Début et Fin pour changer de jour. Les mêmes chiffres existent en tableau. |
| Couleurs | Contrastes notés dans `src/styles/tokens.css`. Aucune information portée par la couleur seule. Anneau de focus à 5,6:1. |
| Préférences | Animations coupées avec `prefers-reduced-motion`, contours ajoutés en mode contraste élevé. |
| Cibles | 44 px pour les boutons et les champs, 24 px au minimum pour les liens des tableaux. |

## Vérifications

- À chaque exécution des tests : règles axe-core sur les composants (`src/test/axe.ts`), hors contrastes que jsdom ne calcule pas.
- Le 1er janvier 2027, dans Chromium avec le vrai back : axe-core (WCAG A et AA, bonnes pratiques) sur les 12 pages, la fenêtre d'ajout de pointage et la connexion, en 1280 et 390 px. Aucun défaut, aucun débordement horizontal.

## Ce qui reste à vérifier à la main

Les outils automatiques ne voient qu'une partie des défauts. Il reste à parcourir l'application avec un lecteur d'écran (VoiceOver ou NVDA) et à relire l'ordre de lecture des tableaux sur téléphone.
