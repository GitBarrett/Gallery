# Q107 — Galerie unique, la version du jeu devient un filtre (T-30d)

- **Statut** : Tranché — Adrien, 01/12/2026 (« galerie unique, pas de signalement pour mauvaise version »)
- **Constat** : la version du jeu d'une capture ne peut pas être vérifiée (aucune métadonnée fiable, interface du jeu
  souvent masquée) ; elle reste déclarée par l'auteur. Une galerie par version rend une erreur de version visible
  partout et disperse le peu de captures du lancement sur cinq pages.
- **Décision** :
  - une seule galerie : la home et Explore montrent les captures de toutes les versions ; la version est un filtre
    facultatif (puces), comme la zone ou la qualité ;
  - `/v/{version}` garde son URL (SEO) et devient la galerie filtrée sur cette version ;
  - la version reste obligatoire à l'upload (« Other » possible) : elle alimente le filtre ; l'auteur la corrige en
    modifiant sa capture, la modération peut la corriger ;
  - aucun motif de signalement « mauvaise version ».
- **Écart aux specs** : 02 § Catégories, US-20.1, US-20.4, US-24.2 (onglets de version) et US-70.5 sont à réécrire
  dans T-30d.
