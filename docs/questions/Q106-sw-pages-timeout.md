# Q106 — Pages servies par le service worker quand le réseau est lent (fix, T-50 / T-51a)

- **Statut** : Tranché — Adrien, 01/12/2026 (option appliquée gardée)
- **Constat** : les navigations HTML publiques passaient par `NetworkFirst` avec un délai de 3 s (03 § PWA). Au-delà,
  le service worker sert la page en cache : une page rendue pour une autre session (visiteur, membre précédent) ou
  d'avant une action. Sur les previews, plus lentes, un membre fraîchement connecté voyait la page « visiteur »
  (bouton Like renvoyant à la connexion, « Report » proposant de se connecter) et un commentaire posté disparaissait
  au rechargement ; trois tests de bout en bout échouaient sur `main`.
- **Option appliquée** (la plus simple et réversible) : `NetworkFirst` sans délai, le cache `pages` ne sert que si
  le réseau échoue (hors ligne, US-64), puis `/offline`. Une réponse lente est attendue.
- **À trancher** : garder ce choix, ou revenir à un délai (avec un cache vidé à la connexion et à la déconnexion, et
  des pages qui restent alors potentiellement périmées pour le membre).
