# Règles métier

Règles de calcul du temps de travail. Elles sont implémentées dans `backend/src/reports/calc/time-calc.ts` et vérifiées par `time-calc.spec.ts`.

Toute modification d'une règle passe par une PR qui met à jour ce fichier et les tests.

## Conventions

- Les instants sont stockés en UTC (`timestamptz`).
- Les jours et les semaines sont calculés dans le fuseau de l'entreprise : `Europe/Paris`.
- Les semaines suivent la norme ISO 8601 : du lundi au dimanche, et la semaine appartient à l'année de son jeudi. 2026 compte 53 semaines.
- Dans les tests, les dates sont écrites en UTC. Paris est à UTC+2 jusqu'au 25 octobre 2026, puis à UTC+1.

## Pointage

| Réf. | Règle | Garantie par |
| --- | --- | --- |
| R-01 | Un employé a au plus une session ouverte. Pointer une arrivée avec une session ouverte renvoie `409`. | Index unique partiel en base |
| R-02 | Pointer un départ sans session ouverte renvoie `409`. | Service time-entries |
| R-03 | L'heure de pointage est celle du serveur. Le client n'envoie jamais d'heure. | `DEFAULT now()`, DTO sans date |
| R-11 | Un pointage n'est jamais modifié sans trace. L'employé demande une correction, que son manager valide. Le manager peut aussi saisir ou corriger directement un pointage de son équipe, avec un motif obligatoire et 24 h au plus. Dans tous les cas, le journal d'audit garde les horaires avant et après. Une demande n'est traitée qu'une fois, et n'écrase jamais une correction ou une confirmation faite par un manager depuis son envoi (`409`). | `entry-writer.ts`, tables `correction_requests` et `audit_logs` |

Ces quatre règles se testent en e2e, avec la base.

## Comptes et équipes

- Un manager administre **tous** les comptes : il crée, modifie et supprime n'importe quelle personne, et peut donc rattacher n'importe quel employé à son équipe ou changer le rôle d'un collègue.
- Il ne modifie que les équipes qu'il dirige, et ne voit les pointages que de leurs membres.
- Le contrôle se fait a posteriori par le journal d'audit : création et suppression de compte, changement de rôle, réinitialisation de mot de passe, arrivée et départ d'un membre, changement de manager et suppression d'équipe y sont inscrits avec leur auteur, sans donnée personnelle.
- On ne supprime pas le compte d'une personne encore pointée : sa session est d'abord fermée.
- Supprimer un compte efface aussi les motifs et commentaires de ses demandes de correction, y compris dans le journal d'audit, et retire ses demandes en attente. Les horaires restent.
- Il reste toujours au moins un manager : personne ne change son propre rôle ni ne supprime son propre compte.

## Calcul des heures

| Réf. | Règle | Fonction |
| --- | --- | --- |
| R-04 | Une session est rattachée au jour local de Paris, pas au jour UTC. | `localDate` |
| R-05 | Une session qui passe minuit compte pour le jour d'arrivée. | `dailyMinutes` |
| R-06 | Les sessions ouvertes ne comptent pas dans les totaux. L'arrondi à la minute se fait une fois sur le total du jour, pas session par session. Le total de la semaine est la somme des totaux du jour. | `dailyMinutes`, `weeklyMinutes` |
| R-07 | Une session de plus de 12 h, ouverte ou fermée, est un oubli probable. Elle est signalée et exclue des totaux jusqu'à sa correction, ou jusqu'à ce qu'un manager confirme qu'elle est réelle (`verified`). | `isSuspicious` |
| R-08 | Plusieurs sessions par jour sont permises (pause déjeuner = départ puis arrivée). Elles s'additionnent et ne se chevauchent jamais. | `dailyMinutes`, `entry-writer.ts` (vérification sous verrou) |
| R-12 | Les durées sont calculées sur des instants UTC : elles restent exactes lors des changements d'heure. | `dailyMinutes` |

## KPI

| KPI | Définition | Fonction |
| --- | --- | --- |
| Ponctualité (R-09) | Jours où la première arrivée est au plus tard à l'heure prévue + 5 min, divisés par les jours travaillés prévus au planning. Sans planning individuel : lundi à vendredi, 09:00. Les jours hors planning (week-end) ne comptent pas. | `punctuality` |
| Écart au contrat (R-10) | Heures travaillées de la semaine − heures contractuelles (35 h par défaut). Positif = heures supplémentaires. Compté à partir de la première semaine complète de la personne (création du compte, ou premier pointage s'il est antérieur). | `contractGapMinutes` |
| Conformité | Alertes quand une journée dépasse 10 h, une semaine 48 h, ou quand le repos entre deux journées est inférieur à 11 h (Code du travail, art. L3121-18, L3121-20, L3131-1). | `complianceAlerts` |

## Moyennes d'équipe (R-13)

- Moyenne quotidienne = total des heures de l'équipe ÷ (membres actifs × jours ouvrés de la période).
- Moyenne hebdomadaire = total des heures ÷ (membres actifs × semaines ISO de la période).
- Une semaine entamée par la période compte comme une semaine entière : passer des semaines complètes.
- Fonctions : `workingDays`, `isoWeekCount`, `teamAverage`.

## Rapports

`personReport` assemble ces règles pour une personne et une période, et les routes `/reports` l'exposent.

- L'écart au contrat se calcule sur des semaines ISO entières, même si la période en coupe une. Seules les semaines terminées entrent dans l'écart cumulé.
- Les alertes de repos tiennent compte de la veille du premier jour de la période, sauf si ce jour est un lundi.

## Limites connues

- L'écart au contrat applique les heures contractuelles actuelles à toutes les semaines, même si elles ont changé depuis.
- La moyenne quotidienne de la semaine en cours divise par ses cinq jours ouvrés : elle reste basse jusqu'au vendredi.
- Les jours fériés sont comptés comme jours ouvrés.
- Un employé à temps partiel compte pour 5 jours par semaine dans les moyennes d'équipe.
- La ponctualité ne compte que les jours où l'employé a pointé : une absence ne fait pas baisser le taux.
- Une pause après une session qui passe minuit est signalée comme un repos trop court. Sans travail de nuit chez Trinity Market, le cas reste exceptionnel.

## Paramètres

| Paramètre | Valeur | Règle |
| --- | --- | --- |
| Fuseau de l'entreprise | `Europe/Paris` | R-04 |
| Durée au-delà de laquelle une session est suspecte | 12 h | R-07 |
| Durée max d'un pointage saisi ou corrigé | 24 h | R-11 |
| Tolérance de retard | 5 min | R-09 |
| Contrat par défaut | 35 h / semaine | R-10 |
