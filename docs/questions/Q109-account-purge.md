# Q109 — Purge d'un compte à J+30 : pseudonymes, sanctions et PostHog (T-55b)

- **Statut** : Tranché — Adrien, 02/12/2026 : 1 (NULL et `actor_ref` dans l'audit), 2 (ok), 3 A (suppression),
  4 A (PostHog retiré de US-09.2). Appliqué en T-55b (ADR-021).
- **Contexte** : US-09.2 demande, dans `audit_log`, `moderation_decisions` et `sanctions`, de remplacer l'identifiant
  du compte purgé par un pseudonyme, et de supprimer la personne PostHog. Le schéma actuel et l'analytics ne le
  permettent pas tel quel. T-55b supprime des données sans retour : rien n'est codé avant ta réponse.
- **Points non précisés par les specs, et option proposée** (la plus simple et réversible) :
  1. **Staff auteur d'une décision** (`audit_log.actor_id`, `moderation_decisions.moderator_id`,
     `sanctions.moderator_id`, `sanctions.lifted_by`) : ce sont des clés étrangères `ON DELETE SET NULL`. Un
     pseudonyme y est impossible sans retirer la clé étrangère. **Proposé** : garder `NULL` (anonymisation, plus
     forte qu'un pseudonyme) et compléter `before`/`after` de l'audit par `actor: "deleted:<8 hex HMAC>"` quand il
     faut relier plusieurs entrées du même ancien membre.
  2. **Compte visé** (`audit_log.target_id` en texte, `moderation_decisions.target_id` d'un profil,
     `reports.target_id` d'un profil) : **proposé** : remplacer l'identifiant par `deleted:<8 hex HMAC(IP_HASH_KEY)>`
     dans `audit_log` et `moderation_decisions` ; supprimer les signalements visant le profil (ils n'ont plus d'objet).
  3. **Sanctions du compte** : `sanctions.user_id` est en `ON DELETE CASCADE`, donc l'historique disparaît avec le
     compte. **Proposé** : migration (expand) `user_id` nullable en `SET NULL` + colonne `subject_ref` (le pseudonyme),
     pour garder l'historique anonymisé un an comme les décisions ; ou, plus simple, accepter la suppression, puisque
     l'empreinte `banned_identities` d'un banni est conservée (US-09.5). **Option appliquée par défaut si tu ne
     tranches pas : la suppression (cascade actuelle).**
  4. **PostHog** : les événements partent avec un identifiant aléatoire propre au navigateur (`analyticsId`), jamais
     l'identifiant du compte ; le serveur ne peut ni retrouver ni supprimer cette « personne ». **Proposé** : retirer
     PostHog de US-09.2 (aucune donnée reliée au compte) et le dire dans la politique de confidentialité ; sinon, il
     faudrait identifier les visiteurs connectés auprès de PostHog (plus de données) et une clé API personnelle
     PostHog en secret.
  5. **R2** : originaux, variantes et avatars du compte supprimés au moment de la purge, et purge du cache des URL
     `/img/*` et `/avatar/*` comme pour une capture masquée. Rien à trancher, rappelé pour mémoire.
