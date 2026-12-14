# Q101 — Classement : variations de rang, top photographes, note de remise à zéro

- **Statut** : Ouverte
- **Contexte** : la maquette `docs/design/Leaderboard.dc.html` affiche trois éléments que l'API
  `GET /api/leaderboard` ne fournit pas. La tâche T-63b reconstruit la page sans eux.
- **Questions** :
  1. Faut-il afficher la variation de rang depuis la période précédente (▲ 3, ▼ 1, « New », —) ? Cela demande
     de comparer aux snapshots `leaderboard_snapshots` de la période précédente et d'ajouter un champ
     `previousRank` à la réponse. Oui / non ?
  2. Faut-il une colonne « Top photographers » (classement des auteurs par J'aime reçus sur la période) ?
     Elle demande un endpoint dédié. Oui / non, et sur quelle période ?
  3. La note « Leaderboard resets every Monday at 00:00 UTC » est-elle la règle définitive ? Elle n'apparaît
     pas dans les specs (`docs/02-specs-fonctionnelles.md`, US-22).
- **Décision en attendant** (T-63b) : pas de variation de rang, pas de colonne des photographes, pas de note de
  remise à zéro. La page garde le podium 2-1-3, les vignettes, la liste 4 à 10, la liste 11 à 50, le bandeau
  « Your best » et le filtre de version (ajouté par la v1, absent de la maquette, conservé).
- **Réponse attendue** : Adrien, pour chacun des trois points.
