# Q114 — JavaScript, LCP mobile et p95 des API : dépassés sur la preview, bloquants ou non

- **Statut** : Tranchée par Adrien le 03/12/2026 : T-57c fusionnée avec JavaScript, LCP et p95 affichés sans bloquer ;
  T-57i applique les options 2 et 3 de Q113 puis rend JavaScript (250 Ko) et LCP bloquants ; T-57j active le Smart
  Placement, parallélise les lectures de l'accueil et de la recherche, puis rend le p95 bloquant.
- **Appliquée** : T-57i, JavaScript à 219 Ko, bloquant. T-57j, Worker placé à Francfort (ADR-022, placement
  explicite plutôt que Smart Placement), p95 vu des runners divisé par 3 à 6 (accueil 1,9 s → 0,33 s) ; les lectures
  en parallèle n'ont rien apporté (retirées) ; depuis les runners américains, l'aller-retour vers Francfort coûte
  ≈ 250 ms, le budget de 300 ms bloque donc sur le temps passé dans le Worker (Server-Timing, previews seulement).
  Le LCP (3,2 s) ne dépend ni du JavaScript ni du serveur mais de l'image principale : T-57k. Écarts (placement
  explicite, p95 mesuré dans le Worker) validés par Adrien le 03/12/2026.
- **Contexte** : T-57c mesure sur la preview de chaque PR (PR #175, 03/12/2026).
  - **LCP** (US-68.1, < 2,5 s, mobile 4G simulée) : accueil 2,95 s, page photo 2,50 s, page de version 1,05 s. Q113
    reportait les options 2 et 3 (Sentry chargé après la page, zod hors du navigateur) « si le LCP mobile reste
    au-dessus de 2,5 s ».
  - **p95 des API publiques** (US-68.4, < 300 ms) : de 364 ms (`/api/photos`) à 2,3 s (recherche sans résultat),
    `/api/game-versions`, une seule requête, à 660 ms. Les runners GitHub sont aux États-Unis : le Worker s'exécute
    près d'eux et chaque requête traverse l'Atlantique vers la base en Europe (Neon). Mesuré depuis la France sur la
    production : 111 à 355 ms (accueil 321 ms, recherche sans résultat 355 ms).
- **JavaScript** (Q113, budget 250 Ko bloquant) : 288 à 292 Ko sur la preview après l'option 1 de Q113, contre
  291 à 295 Ko avant. L'essai de Q113 surestimait le gain : build local mesuré à 343 Ko gzip pour tout le
  JavaScript sans les drapeaux Sentry, 323 Ko avec (morceau contenant Sentry : 76 → 54 Ko). L'option 1 seule ne
  suffit pas ; les options 2 (Sentry chargé après la page) et 3 (zod hors du navigateur) de Q113 sont nécessaires,
  et la condition posée pour elles (LCP mobile au-dessus de 2,5 s) est remplie.
- **En attendant** : JavaScript, LCP et p95 sont mesurés et affichés dans la CI, sans la bloquer ; poids, CLS et
  scores Lighthouse restent bloquants.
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
