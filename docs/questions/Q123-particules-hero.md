# Q123 — Particules, voiles et crédit de la hero de la home

- **Statut** : Tranchée par Adrien le 14/12/2026 (« Lucioles + poussière de lune », densité 0,3).
- **Contexte** : la hero fixe (Q99) reste sans animation dans les specs ; la maquette `Hero-LuciolesLune` ajoute un
  calque de particules, des voiles plus légers et un crédit lié au profil de l'auteur.
- **Décisions** :
  1. **Hero fixe** : rien ne change dans le choix de l'image (Q99). Le mécanisme dynamique reste en commentaire dans
     `HomeHero.vue`, sans nouveau réglage.
  2. **US-45.2 suspendue** : le gagnant d'un concours ne remplace pas la hero tant que la hero est fixe.
  3. **Particules** : 8 lucioles (55 % chaudes, 45 % froides) et 12 grains de poussière le long du rai de lune, aucune
     étincelle. Positions calculées une fois, déterministes, en % du cadre 16:9 de l'image ; aucune dans la zone du texte.
     Animations CSS seulement ; figées si `prefers-reduced-motion`.
  4. **Voiles allégés** : le voile haut passe de 88 % → 0 sur 22 % à 50 % → 0 sur 120 px, pour que le rai de lune
     reste visible.
  5. **Crédit** : « Background: a screenshot by AshBarrett », le pseudo mène à `/u/AshBarrett`.
  6. **Pas d'accroche** au-dessus du titre (retirée des maquettes).
- **Code** : `app/features/home/hero-particles.ts`, `HomeHero.vue`, tokens `--color-firefly-*`, `--color-moondust*`,
  `--color-veil-top|mid|side`.
- **Action Adrien** : confirmer que le compte `AshBarrett` existe en production ; sinon le lien mène à une 404.
- **Voir aussi** : Q99 (hero fixe, crédit désormais lié), US-24.5, US-45.2.
