# Q100 — Contenu de la page concours : récompenses, règles, concours passés

- **Statut** : Ouverte
- **Contexte** : la maquette `docs/design/Contest.dc.html` affiche une colonne latérale avec « Quest rewards »,
  « Rules » et « Past contests ». La tâche T-64e reconstruit la page sans cette colonne.
- **Questions** :
  1. Quelles récompenses (1er, 2e et 3e, tous les participants) et quelle mise en avant (héros de la home
     pendant une semaine pour le 1er) sont promises ? La maquette affiche « [REWARD] » : pas de texte définitif.
  2. Quelles règles affiche-t-on sur la page ? La maquette en propose cinq, dont « zone capitale »,
     « pas d'overlay d'interface » et « la modération peut disqualifier » ; seules les règles de US-41.2 (une
     participation par joueur) et US-42.3 (égalité : la plus ancienne passe devant) sont dans les specs.
  3. Faut-il une liste des concours passés sur la page (vainqueur, nombre de participations) ? Elle demande un
     endpoint qui n'existe pas encore (les concours `closed` sont listés dans l'archive du hub).
- **Décision en attendant** (T-64e) : pas de colonne latérale ; la page affiche le bandeau, les compteurs et le
  classement en cartes. Aucun texte « [REWARD] » n'est publié.
- **Réponse attendue** : Adrien, avec les textes définitifs des récompenses et des règles.
