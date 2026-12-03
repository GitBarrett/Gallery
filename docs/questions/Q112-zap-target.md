# Q112 — Scan OWASP ZAP : quelle cible, et avant quelle mise en production

- **Statut** : Tranchée par Adrien le 03/12/2026 : scan ajouté au workflow de déploiement, sur la version qui vient
  d'être déployée, avec retour arrière si une alerte « High » apparaît ; appliquée en T-57m.
- **Contexte** : `08-securite.md` § 11 demande un scan ZAP baseline « sur l'URL de preview, hebdomadaire et avant
  chaque mise en production ». Il n'existe pas de preview permanente : chaque preview vit le temps de sa PR, et la
  production est déployée à la demande depuis `main`, sans preview de release.
- **Appliqué en T-57b** (le plus simple et réversible) : scan **passif** (baseline : il parcourt le site et lit les
  réponses, sans attaque) chaque lundi sur la **production**, qui est publique ; scan à la demande d'une preview
  (Actions → zap → *Run workflow*, l'URL `ls-pr-<n>`), avec le jeton Access ajouté pour ce seul hôte. Une alerte
  « High » fait échouer le run, et GitHub l'envoie par email.
- **Avant une mise en production** : pas de blocage automatique. Option proposée : lancer le scan sur la preview de la
  dernière PR fusionnée avant `deploy-production` (manuel), ou l'ajouter au workflow de déploiement (le scan porte
  alors sur la version qui vient d'être déployée, avec retour arrière si une alerte « High » apparaît).
