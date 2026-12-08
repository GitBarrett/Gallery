# Passation Phase 6 — Quêtes secrètes, Concours, Hauts faits & Admin

Document de reprise pour Claude Code / Adrien (état au 08/12/2026).

---

## 1. Ce qui a été ajouté sur `feat/phase6-v1x`

- **Phase 6 complète (`T-60` à `T-74`)** derrière leurs feature flags (`false` par défaut dans `site_settings`) :
  - Abonnements & fil (`T-60`), Collections (`T-61`), Récap email hebdomadaire (`T-62`), Classement (`T-63`).
  - Concours complets (`T-64a`–`T-64d`) + branchement du concours `open` sur `QuestBanner` (`app/features/home/useOpenContest.ts`).
  - Export de données RGPD (`T-65`), Publicité & CSP conditionnelle (`T-67`), Dons & badge Supporter (`T-68`–`T-69`).
  - Versions des Terms (`T-70`), Recours in-app (`T-71`), Easter eggs (`T-72`).
  - Moteur de quêtes secrètes & back-office `/admin/secrets` (`T-73`–`T-74`).
- **Terminal secret joueur** : `app/features/surprises/SecretTerminal.vue` (tiroir façon terminal en bas de l'écran, déclencheur discret `✦` dans `AppFooter.vue` quand `features.secrets` est actif, page `noindex` `/secrets/[slug]`, Hall of Seekers + retrait).
- **Système de Hauts faits (`features.achievements`)** :
  - Catalogue de 15 hauts faits (`10` / `25` / `50` pts, 5 catégories : `exploration`, `rarity`, `social`, `contests`, `feats`) dans `shared/domain/achievements.ts`, branché sur les stats publiées et `user_badges` (aucune migration supplémentaire).
  - Page `/achievements`, onglet & total de points sur `PublicProfile.vue`.
  - Bannière façon jeu `AchievementToast.vue` (cadre doré, blason, points, reflet animé, détection silencieuse des nouveautés via `localStorage`).
- **Administration** :
  - `/admin/settings` refondu avec toggle switches immédiats pour tous les `features.*`.
  - Barre de navigation persistante `AdminNav.vue` sur toutes les pages `/admin/*`.
  - Bouton **Administration** dans le header (`AppHeader.vue`) et sur le profil (`PublicProfile.vue`) pour `admin` / `moderator`.

---

## 2. Mise en production & migrations

1. Fusionner d'abord les PRs **#222, #223, #224, #225** sur `main`.
2. Rebaser `feat/T-57am-photo-views` (`0039_photo_views.sql`) sur `main` et la fusionner.
3. Rebaser `feat/phase6-v1x` sur `main` et renuméroter les migrations locales `0039`–`0049` en `0040`–`0050` (pour éviter le conflit avec `0039_photo_views.sql`).
4. Tous les flags `features.*` restent à `false` au déploiement ; activation progressive depuis `/admin/settings`.

---

## 3. Idées de quêtes secrètes (`T-74`, `features.secrets`)

Les 3 scénarios ci-dessous sont prêts dans `scripts/seed-secrets.mjs --template` pour être insérés en statut **`draft`** (invisibles jusqu'à activation dans `/admin/secrets`) et sortis de manière espacée dans le temps :

### Quête 1 — `the-lost-shot` (*The Lost Shot* / *La Capture Perdue*)
1. **Point de départ public** : indice dans le footer / message discret invitant à chercher le cri du murloc.
2. **Étape 1** : réponse `mrglglgl` → indice 2 : *« Le photographe a quitté Azeroth pour une île flottante hors des deux continents. »*
3. **Étape 2** : réponse `zephras isle` → indice 3 : *« Répétez le code ancien devant la Capture de la semaine. »*
4. **Étape 3** : réponse `konami` → victoire + badge `secret_keeper` + entrée au Hall of Seekers.

### Quête 2 — `uncharted-zone` (*The Uncharted Zone* / *La Zone Inexplorée*)
1. **Étape 1** : nom du sort de retour de la page 404 → réponse `hearthstone`.
2. **Étape 2** : *« Quelle qualité de capture brille de la couleur des légendes ? »* → réponse `legendary`.
3. **Étape 3** : *« Quel cri de guerre ouvre une capture au hasard dans la recherche ? »* → réponse `leeroy`.

### Quête 3 — `oath-of-two-factions` (*Oath of Two Factions* / *Le Serment des Deux Factions*)
1. **Étape 1** : année de sortie d'Azeroth / WoW → réponse `2004`.
2. **Étape 2** : paladin impatient dans la recherche → réponse `leeroy`.
3. **Étape 3** : île volante hors Kalimdor et Royaumes de l'Est → réponse `zephras isle`.

### Commande CLI pour les créer en `draft`
```bash
node scripts/seed-secrets.mjs --template > quests.local.json
DATABASE_URL="..." IP_HASH_KEY_CURRENT="..." node scripts/seed-secrets.mjs quests.local.json
```
*(Garder `quests.local.json` hors Git.)*

---

## 4. Idées de concours (`features.contests`, `/admin/contests`)

1. **Night Capitals / Capitales de nuit** : captures de villes prises de nuit (filtre heure en jeu / ambiance nocturne).
2. **Azeroth Autumn / Automne en Azeroth** : paysages aux couleurs chaudes (bois des Chants éternels, Azshara, Clairières de Tirisfal).
3. **Floating Isles & Hidden Realms / Îles flottantes & Royaumes cachés** : mise en avant de Zephras Isle, Outreterre, etc.
4. **Twin Factions / Factions en duel** : captures mettant en scène l'esthétique Alliance ou Horde (sans filtre obligatoire, vote à l'aveugle activable).
5. **Minimalist UI / Sans interface** : compositions épurées plein écran (test du plein écran 2400px).
