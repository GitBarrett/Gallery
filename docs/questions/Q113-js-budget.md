# Q113 — Budget JavaScript de 170 Ko : dépassé (≈ 270 Ko), quelles mesures

- **Statut** : Tranchée par Adrien le 03/12/2026 : options 1 et 4 (traces retirées du navigateur, budget JS de
  250 Ko bloquant dans la CI) ; 2 et 3 plus tard si le LCP mobile reste au-dessus de 2,5 s. Appliquée en T-57c.
- **Contexte** : `03-architecture.md` fixe « JS initial < 170 Ko gzip ». Mesuré le 03/12/2026 sur la production
  (Lighthouse mobile) : accueil 280 Ko de JavaScript transférés, galerie 272 Ko ; poids total 501 Ko (budget 1,2 Mo :
  respecté) ; scores performance 86 (accueil) et 97 (galerie), LCP de l'accueil 2,9 s (objectif US-68.1 : 2,5 s).
  Les plus gros morceaux : **Sentry navigateur 77 Ko**, Vue + zod 42 Ko, Vue 35 Ko, i18n 17 Ko, Turnstile 12 Ko ;
  53 fichiers chargés.
- **Essai** : sans le suivi de performance de Sentry côté navigateur (`__SENTRY_TRACING__: false`), le morceau Sentry
  passe de 76 à 18 Ko et la page charge 239 Ko au lieu d'environ 297 Ko (mesure gzip locale).
- **Options** :
  1. **Retirer les traces de performance côté navigateur** (les erreurs restent remontées ; les traces 10 % restent
     côté serveur) : −58 Ko, une ligne de configuration. Écart à 03 (« échantillonnage des traces 10 % »).
  2. **Charger Sentry après la page** (import différé au premier temps libre) : −18 Ko de plus ; une erreur survenue
     pendant le chargement n'est plus remontée.
  3. **Sortir zod du navigateur** (les réponses de l'API ne sont plus revalidées côté client, seulement typées) :
     environ −15 Ko ; moins de défense contre une réponse inattendue.
  4. **Relever le budget** à 250 Ko et le faire respecter tel quel par la CI.
- **Proposé** : 1 + 4 tout de suite (budget 250 Ko bloquant), 2 et 3 plus tard si le LCP mobile reste au-dessus de
  2,5 s. T-57c attend la réponse pour fixer le seuil bloquant de la CI.
