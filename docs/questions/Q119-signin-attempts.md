# Q119 — Tentatives de connexion simultanées (T-57ac)

- **Statut** : Tranchée par Adrien le 06/12/2026 : option 1.
- **Contexte** : audit du 06/12/2026. La connexion lit les compteurs d'échecs, vérifie le mot de passe (Argon2id,
  lent), puis compte l'échec (`signin.ts`). Des requêtes envoyées en même temps lisent toutes « 0 échec » avant qu'une
  seule soit comptée : les limites de US-03.3 (Turnstile après 5 échecs en 15 min, blocage après 20 en 1 h par compte)
  se contournent par le parallélisme, depuis plusieurs IP.
- **Options** :
  1. Compter chaque **tentative** (réussie ou non) avant de vérifier le mot de passe, sur le blocage par compte
     (20 par heure) : le compteur exact en base est atomique, aucune course. Un membre qui se connecte plus de 20 fois
     en une heure serait bloqué jusqu'à la fin de l'heure (improbable).
  2. Garder le comptage des seuls échecs et sérialiser les connexions d'un même compte (verrou en base) : plus de
     code, même effet.
  3. Ne rien changer : le TOTP protège déjà le staff ; seul un compte membre est exposé.
- **Option proposée** : 1 (la plus simple ; les 5 échecs avant Turnstile restent comptés comme aujourd'hui).
- **Appliqué** : T-57ad (`signin.ts` : `consume` du blocage avant la vérification ; l'email d'alerte part toujours une fois).
