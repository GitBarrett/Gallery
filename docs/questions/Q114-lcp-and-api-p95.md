# Q114 — LCP mobile et p95 des API : dépassés sur la preview, bloquants ou non

- **Statut** : À valider — Adrien
- **Contexte** : T-57c mesure sur la preview de chaque PR (PR #175, 03/12/2026).
  - **LCP** (US-68.1, < 2,5 s, mobile 4G simulée) : accueil 2,95 s, page photo 2,50 s, page de version 1,05 s. Q113
    reportait les options 2 et 3 (Sentry chargé après la page, zod hors du navigateur) « si le LCP mobile reste
    au-dessus de 2,5 s ».
  - **p95 des API publiques** (US-68.4, < 300 ms) : de 364 ms (`/api/photos`) à 2,3 s (recherche sans résultat),
    `/api/game-versions`, une seule requête, à 660 ms. Les runners GitHub sont aux États-Unis : le Worker s'exécute
    près d'eux et chaque requête traverse l'Atlantique vers la base en Europe (Neon). Mesuré depuis la France sur la
    production : 111 à 355 ms (accueil 321 ms, recherche sans résultat 355 ms).
- **En attendant** (option la plus simple et réversible) : LCP et p95 sont mesurés et affichés dans la CI, sans la
  bloquer ; JavaScript, poids, CLS et scores Lighthouse restent bloquants.
- **Options pour le p95** :
  1. **Placement du Worker près de la base** (Smart Placement de Cloudflare, une ligne dans `wrangler.toml`, ADR) :
     une seule traversée par requête au lieu d'une par requête SQL, pour tous les visiteurs lointains ; puis
     paralléliser les lectures de l'accueil et de la recherche (jusqu'à 6 requêtes à la suite aujourd'hui).
  2. **Mesurer le temps serveur** (en-tête `Server-Timing`) plutôt que le temps vu par le runner : indépendant du lieu
     de mesure, mais garde l'effet transatlantique tant que le Worker n'est pas placé.
  3. **Garder la mesure informative** et suivre le p95 réel en production (Cloudflare Analytics) depuis l'Europe.
- **Options pour le LCP** : appliquer les options 2 et 3 de Q113, puis rendre le LCP bloquant ; ou le laisser
  informatif jusqu'à l'ouverture publique.
- **Proposé** : p95 → option 1, puis rendre la mesure bloquante ; LCP → options 2 et 3 de Q113 dans une tâche dédiée,
  puis bloquant.
