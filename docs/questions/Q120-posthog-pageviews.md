# Q120 — Pages vues dans PostHog (T-57af)

- **Statut** : Tranchée par Adrien le 06/12/2026 : pages vues envoyées, et les événements manquants branchés.
- **Contexte** : le tableau de bord PostHog restait vide (« Pageview has never been sent ») : le site n'envoyait que
  `photo_shared` et `bug_reported`, sans SDK ni pages vues ; l'audience était mesurée par Cloudflare Web Analytics.
- **Options** :
  1. Audience dans Cloudflare seulement (sans consentement), PostHog pour les actions.
  2. Ajouter `$pageview` dans PostHog, après consentement, pour les entonnoirs (visite → inscription → envoi).
- **Décision** : option 2, sans SDK ni autocapture. Chaque page envoie son **modèle de route** (`/u/[username]`,
  `/p/[id]`), jamais l'URL réelle : ni pseudo, ni identifiant de capture, ni recherche (08-securite.md). Les mentions
  légales disaient déjà « pages visitées ».
- **Non mesurés** : `photo_published` (décidé côté serveur par la modération) et la connexion par OAuth (redirection
  serveur) : le consentement n'est connu que du navigateur.
- **Appliqué** : T-57af.
