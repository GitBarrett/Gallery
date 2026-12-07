# Q121 — Vérifications de la CI et Bot Fight Mode (T-57ag)

- **Statut** : Tranchée par Adrien le 07/12/2026 : option 2.
- **Contexte** : le déploiement de production du 06/12 (run 47705196249) a été annulé automatiquement : le smoke test
  recevait 403 sur `https://legendaryshots.cc/api/health` depuis GitHub Actions, alors que le site répondait 200
  ailleurs. Le Bot Fight Mode de la zone, activé le 06/12, bloque les IP des runners et ne se contourne pas par règle
  WAF sur le plan Free (08-securite.md § 2).
- **Options** :
  1. Désactiver Bot Fight Mode jusqu'au plan Pro.
  2. Garder Bot Fight Mode ; smoke test, retour arrière et ZAP visent `https://legendary-shots.aleygues.workers.dev`
     (même Worker, même version).
- **Décision** : option 2. Limites acceptées : la CI ne vérifie plus le chemin du domaine (DNS, règles de zone,
  cache) ; ZAP lit les en-têtes du Worker, pas ceux qu'ajouterait la zone. `workers_dev` reste actif en production,
  donc le site est joignable sans les protections de la zone (WAF, Bot Fight Mode) : les limites du Worker (§ 8) et
  Turnstile s'y appliquent toujours.
- **Appliqué** : T-57ag (`deploy-production.yml`, `zap.yml`).
