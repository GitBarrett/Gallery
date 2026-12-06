# Q118 — Couverture du profil

- **Statut** : Tranchée par Adrien le 05/12/2026.
- **Contexte** : demande d'Adrien du 05/12/2026 (« comment on upload une cover ? ») ; le bandeau du profil était un
  dégradé décoratif, aucune spec ne prévoyait de couverture.
- **Options** :
  1. Choisir une de ses captures publiées comme couverture (aucun nouvel envoi, variantes `/img` existantes, déjà
     modérée).
  2. Envoyer une image dédiée, comme l'avatar (nouveau type de fichier R2, recadrage en bandeau, modération
     Sightengine).
- **Décision** : option 1. Le choix se fait par « Mettre en couverture » sur une capture publiée de « Mes captures » et se
  retire depuis son propre profil. Seule une capture publique du membre est acceptée (400 sinon) ; masquée, dépubliée
  ou de version archivée, le bandeau par défaut revient (le choix est gardé) ; supprimée, le choix disparaît (clé
  étrangère `set null`). Un membre suspendu peut changer sa couverture : c'est une capture déjà publique, pas un
  nouveau contenu (contrairement à la bio).
- **Appliqué** : T-57z (US-05.5).
