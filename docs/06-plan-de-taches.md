# 06 — Plan de tâches

## Règles d'exécution
1. Prendre **la première tâche non cochée** dont toutes les dépendances sont cochées. Ne jamais anticiper une tâche suivante. L'ordre des phases privilégie la valeur métier (24/11/2026) : la fin du chantier staff (T-18d, T-18e, T-18c) est placée en tête de la phase 5, juste avant la modération qui en a besoin.
2. **Definition of Ready** (vérifiée avant de coder) : stories et AC référencés lus ; sections d'architecture, de sécurité et de Clean Architecture concernées lues ; questions bloquantes absentes de `09-questions-ouvertes.md` (sinon : appliquer l'option par défaut et le signaler).
3. **TDD** : écrire d'abord les tests listés dans la tâche (identifiants `US-xx.n`), les voir échouer, puis coder.
4. **Une tâche = une branche `feat/T-xx-slug` = une PR**, ≈ 800 lignes de code applicatif au plus (hors tests et migrations ; 400 jusqu'au 24/11/2026). Si c'est plus gros, découper et le noter dans la PR.
5. **Definition of Done** (toutes obligatoires) :
   - tests listés écrits et verts ; couverture et `pnpm test:trace` OK (`11-strategie-de-tests.md`) ;
   - lint, typecheck, dependency-cruiser, gitleaks OK ;
   - checklist sécurité `08-securite.md` § 10 cochée dans la PR ;
   - migrations rétrocompatibles (expand → migrate → contract) et seed mis à jour ;
   - textes en i18n EN et FR ; écrans conformes aux maquettes `docs/design/` en desktop et à 360 px — pour un écran sans maquette (réglages, back-office, cookies, 404/500), composer uniquement avec le design system et joindre à la PR des captures desktop et mobile pour validation ;
   - accessibilité : navigation clavier et axe-core sans violation sérieuse sur les écrans touchés (US-75) ;
   - tout composant ajouté ou modifié dans `app/components/ui` a sa story Storybook à jour, tous ses états compris, et sa section du playbook (ADR-019) ;
   - preview déployée, E2E et Lighthouse verts ;
   - si la tâche ajoute des données personnelles : cascade de suppression (US-09) et rétention mises à jour ;
   - tâche cochée ici, écarts et décisions résumés dans la PR, ADR si nouvelle décision d'architecture.
6. Toute fonctionnalité incomplète en production est masquée par un flag (`site_settings.features.*`).
7. **Action humaine** : certaines tâches demandent une action d'Adrien (comptes, domaines, secrets). Préparer tout le reste, documenter la marche à suivre dans la PR et s'arrêter.
8. **Découpage** (20/11/2026) : une tâche trop grosse est découpée en sous-tâches suffixées (`T-03a`, `T-03b`…) qui gardent le numéro d'origine, pour que les renvois des autres documents restent valables. Chaque sous-tâche vise ≈ 800 lignes de code applicatif ou moins et liste ses dépendances.

Légende des tests : **U** unitaire, **I** intégration (API/base), **E** E2E Playwright.

---

## Phase T-00 — Prototypes (avant toute infrastructure)

Scripts jetables dans `prototypes/` (conservés dans `main` pour mémoire, jamais importés par l'application). Chaque prototype a un critère de réussite et un repli ; le résultat est consigné dans `docs/adr/` et dans la matrice d'architecture (`03-architecture.md`). Pas de code applicatif dans cette phase.

- [x] **T-00a Mémoire Worker et 8K** : décoder une capture 8K (7680×4320) dans un Worker n'est pas permis (ADR-011) ; mesurer la mémoire du chemin binding Images avec une image 33,2 Mpx. Réussite : aucune erreur mémoire sur 20 Mo. Repli : limite sous 20 Mpx côté serveur et conversion navigateur obligatoire au-delà.
- [x] **T-00b Binding Images 33,2 Mpx** : confirmer les limites exactes du binding Images (dimension, taille d'entrée, nombre de transformations facturées). Réussite : les 4 variantes et la vignette 64 px sont produites pour un JPEG 8K. Repli : réduire les largeurs de variantes ou passer à deux étapes.
- [x] **T-00c Traitement parallèle** : traiter trois PNG 5120×2160 en parallèle, mesurer le temps total et les erreurs. Réussite : moins de 30 s par capture et aucune erreur. Repli : file séquentielle par capture.
- [x] **T-00d Hachage de mot de passe** : mesurer Argon2id et scrypt (`@noble/hashes`) sur Workers, temps de calcul et mémoire (Q5). Réussite : moins de 500 ms par hachage. Repli : scrypt avec paramètres documentés.
- [x] **T-00e Latence Worker vers Neon** : mesurer la latence d'une requête simple via Hyperdrive et Smart Placement, depuis Paris. Réussite : médiane sous 50 ms. Repli : placer le Worker dans la région de la base, ou accepter une latence plus haute documentée.
- [x] **T-00f Files et crons Nitro** : valider les hooks `cloudflare:queue` et `cloudflare:scheduled` sur un Worker minimal (T-03 en reprend le résultat). Réussite : un message et un cron traités. Repli : consommateur Queue en Worker séparé.
- [x] **T-00g Preview par PR** : créer et supprimer un Worker de preview avec sa Queue, sa branche Neon et son préfixe R2. Réussite : création en moins de 5 min, suppression complète. Repli : preview partielle (Worker sans Queue) documentée.
- [x] **T-00h Comparaison d'hébergement** : comparer l'option A (tout Cloudflare) et l'option B (Vercel pour l'application, stockage des images ailleurs) avec les résultats T-00a à T-00g et le chiffrage aux prix actuels. Pondérations validées le 18/11/2026 : coût 25 %, simplicité 20 %, performance 15 %, sécurité et exploitation 15 %, portabilité 15 %, previews 10 %. Réussite : décision consignée en ADR. AWS écarté le 18/11/2026 (configuration des droits et permissions jugée trop complexe).

**Dépendances** : T-02 et T-03 dépendent de T-00h.

## Phase 0 — Fondations (squelette déployé de bout en bout)

- [x] **T-01a Squelette Nuxt et qualité de code**
  Nuxt 3+ TypeScript strict, pnpm, arborescence de `10-clean-architecture.md` (`shared/`, `server/modules`, `server/platform`, `app/features`, `app/components/ui`…) avec un fichier d'exemple par dossier, ESLint (`vue/no-v-html`, `no-explicit-any`), Prettier, commitlint (Conventional Commits), gitleaks en pre-commit, `.env.example` ; `prototypes/` exclu d'ESLint, du `tsconfig`, de Vitest et de dependency-cruiser.
  Tests : `pnpm lint` et `pnpm typecheck` verts sur le squelette.

- [x] **T-01b Outillage de test** (dép. T-01a)
  Vitest (projets unit / component / integration, seuils de couverture de `11-strategie-de-tests.md` § 2), Playwright (projets desktop, iPhone 14, Pixel 7), script `pnpm test:trace` (chaque AC [MVP] référencé dans un test), script `pnpm check`.
  Tests : un test d'exemple par projet ; `test:trace` échoue sur un AC [MVP] sans test, puis passe une fois l'exemple retiré du périmètre.

- [x] **T-01c Contrôle d'architecture** (dép. T-01a)
  dependency-cruiser avec les règles de `10-clean-architecture.md` § 7, `pnpm arch`.
  Tests : U (le contrôle échoue sur un import interdit d'exemple, puis l'exemple est retiré).

- [x] **T-02a Socle serveur** (dép. T-01b, T-01c)
  `server/platform` : config validée par Zod au démarrage, logger JSON sans données personnelles, type `Result`, erreurs métier → HTTP au format commun, identifiant de corrélation (`cf-ray`), container de composition, ports `Clock` et `IdGenerator` (UUID v7), `GET /api/health`.
  Tests : U (mapping des erreurs, config manquante = échec), I (format d'erreur, health).

- [x] **T-02b Sécurité HTTP** (dép. T-02a)
  nuxt-security : en-têtes, CSP à nonce, vérification d'origine des mutations. Sentry déplacé en T-03a (20/11/2026) : son intégration Workers ne se vérifie qu'avec le compte et un déploiement réel.
  Tests : I (en-têtes présents, CSP avec nonce, mutation cross-origin refusée).

- [x] **T-03a Déploiement de production** (dép. T-02b) — **action humaine** : jeton Cloudflare de la CI dans les secrets GitHub. Découpée le 20/11/2026 en T-03a, T-03e et T-03f. Le domaine (Q3) n'est pas requis : `*.workers.dev` suffit (domaine en T-58).
  `wrangler.toml` de production (Worker `legendary-shots`, bindings R2 privé, Hyperdrive sans cache (ADR-016), Images, variables), build Nitro `cloudflare_module`, `/api/health` qui vérifie la base et R2 (503 si un contrôle échoue), bucket de production et sa politique CORS, démarrage refusé en production avec `NUXT_FAKE_PROVIDERS=true`, workflow `deploy-production` depuis `main` (secrets publiés avec la version, `--secrets-file`, T-00g) qui échoue si l'artefact contient une route `/__test`.
  DoD : `/api/health` de production OK (base et R2) ; l'artefact de production ne contient aucune route `/__test`.

- [x] **T-03e Queues et crons de production** (dép. T-03a)
  Queues et DLQ de `03-architecture.md` § Files, Cron Triggers du MVP (horaire et quotidien ; `*/5` et hebdomadaire avec leurs tâches v1.x), aiguillage des hooks Nitro `cloudflare:queue` et `cloudflare:scheduled` vers les consommateurs par nom de file (acquittement message par message, T-00f), consommateur et cron de test.
  DoD : un message et un cron de test traités en production.

- [x] **T-03f Sentry et Web Analytics** (dép. T-03a) — **action humaine** : compte et projet Sentry (DSN), jeton du beacon Web Analytics.
  Sentry serveur (intégration Workers) et client (`dataCollection` restrictif, ex-`sendDefaultPii: false` ; rapport des violations CSP), beacon Web Analytics ajouté par Nuxt avec nonce (injection automatique désactivée dans le tableau de bord).
  DoD : une erreur de test reçue dans Sentry, sans donnée personnelle ; le beacon se charge sans violation CSP.

- [x] **T-03b Création des previews** (dép. T-03e) — **action humaine** : secret `NEON_API_KEY` et droits Queues, Hyperdrive et R2 du jeton de la CI.
  Workflow `preview-deploy` repris de `prototypes/t00g-preview` (ADR-013, ADR-016) : Worker `ls-pr-{n}`, Queues et DLQ suffixées, branche Neon `pr-{n}`, configuration Hyperdrive dédiée sans cache, préfixe `pr-{n}/` du bucket `ls-preview` (CORS des previews), secrets publiés avec la version, `noindex`, commentaire de la PR avec l'URL.
  DoD : la preview d'une PR répond sur `/api/health` ; un message de Queue est traité sur la preview ; deux PR en parallèle ne partagent ni Queue ni base ; un PUT navigateur vers une URL présignée du bucket de preview passe le CORS.

- [x] **T-03c Suppression des previews** (dép. T-03b)
  Workflow `preview-cleanup` à la fermeture de la PR (consommateurs retirés avant le Worker, T-00g), balayage hebdomadaire des ressources orphelines.
  DoD : la fermeture d'une PR supprime toutes ses ressources, vérifié par l'API.

- [x] **T-03d Protection des previews et périmètre** (dép. T-03b) — **action humaine** : activer Zero Trust.
  Cloudflare Access « tous les Workers » avec bypass du seul Worker de production, jeton de service pour la CI. WAF, règle de limitation et Bot Fight Mode (`08-securite.md` § 2) exigent une zone : reportés au branchement du domaine en T-58 (Q24).
  DoD : une preview sans jeton Access est refusée ; la CI y accède avec le jeton de service ; la production reste publique.

- [x] **T-04a CI : contrôles de PR** (dép. T-03b)
  Workflow `ci` (`11-strategie-de-tests.md` § 7) : lint, typecheck, `arch`, unitaires et couverture, `test:trace`, artefact de production sans route de test, intégration (Postgres de CI, Q15), gitleaks, Semgrep CE (à la place de CodeQL, Q26), `pnpm audit` ; actions épinglées par SHA ; Dependabot. Pas de protection de `main` (Q26). L'étape de CI des migrations arrive avec leur runner (T-05a).
  Tests : une PR de démonstration échoue sur chaque garde.

- [x] **T-04b CI : preview, E2E et production** (dép. T-04a, T-03d)
  Playwright smoke sur la preview (jeton Access), Lighthouse CI, smoke de production après déploiement et retour arrière.
  Tests : la CI elle-même.

- [x] **T-04c CI plus rapide** (dép. T-04b) — ajoutée le 22/11/2026
  Un seul build Nuxt par type de serveur (normal et preview) pour tous les tests `tests/api` au lieu d'un build par fichier ; E2E sur 2 workers en CI au lieu d'un.
  Tests : la CI elle-même (durées comparées dans la PR).

- [x] **T-04d Déploiement de production à la demande** (dép. T-04c) — ajoutée le 23/11/2026
  Production déployée à la demande (`workflow_dispatch`), plus à chaque fusion dans `main` (choix d'Adrien du 23/11/2026) ; smoke test réduit à son périmètre (`11-strategie-de-tests.md` § 7 : santé, accueil, cookie de session) au lieu de toute la suite E2E, que les previews exécutent déjà ; navigateurs Playwright mis en cache par version (`actions/cache`).
  Tests : la CI elle-même, puis un déploiement de production manuel.

- [x] **T-04e Environnement local complet** (dép. T-04d) — ajoutée le 23/11/2026
  PostgreSQL 18 dans WSL Ubuntu (`scripts/local-postgres.sh`, bases `ls_dev` et `ls_test`, réveillé par `pnpm dev`, `test:int`, `db:seed` et `db:migrate`) ; `pnpm db:seed` (compte de test vérifié et invitation) ; routes de test et fournisseurs factices sous `nuxt dev`. Les emails ne partent pas en local (pas de Queues).
  Tests : U (mot de passe du seed accepté par l'application), connexion locale vérifiée, tests d'intégration chronométrés (147,8 s sur Neon, 66,6 s en local pour `tests/api/oauth` et `auth`).

- [x] **T-05a Base de données : socle** (dép. T-03a)
  Drizzle, conventions (UUID v7, `timestamptz`, `created_at`/`updated_at`, index), runner de migrations, tables transverses `outbox`, `processed_messages`, `site_settings`, `audit_log` (rôle base sans UPDATE/DELETE), `rate_limit_counters`, `donations` (flag désactivé), seed de base, transaction de test annulée.
  Tests : I (migration sur base vierge, rôle d'audit sans UPDATE/DELETE). Étape `ci` des migrations (`11-strategie-de-tests.md` § 7 : base vierge et copie du schéma de production).

- [x] **T-05b Unité de travail et outbox** (dép. T-05a)
  `UnitOfWork`, relais outbox → Queues, garde d'idempotence `processed_messages` pour les consommateurs.
  Tests : I (relais outbox, double livraison ignorée), contrat `UnitOfWork`.

- [x] **T-05c Limitation de débit** (dép. T-05a)
  Port `RateLimiter` : bindings Workers Rate Limiting déclarés dans `wrangler.toml` (déplacés de T-03e, 20/11/2026) et leur adaptateur (fenêtres courtes) et compteurs en base (fenêtres longues, `08-securite.md` § 8), purge horaire des fenêtres échues.
  Tests : I (compteur exact sur une fenêtre d'une heure), contrat `RateLimiter`.

- [x] **T-06a Design system : fondations** (dép. T-01a)
  CSS natif selon ADR-014 : `tokens.css` (tokens de `07-design.md`), `base.css`, polices auto-hébergées via `@nuxt/fonts`, Stylelint (valeurs en dur interdites hors tokens) ; composants Button, Input, Card, EmptyState, LogoMark. Storybook (ADR-019) : `@nuxtjs/storybook`, addon a11y, page « Fondations » (tokens), une story par composant, build en CI, publication sous `/storybook/` en production (publique, `noindex`) et sur les previews ; **playbook** en pages MDX (introduction et principes, fondations, accessibilité, rédaction, contribuer) et section d'usage de chaque composant.
  Tests : composants (rendu, axe), Stylelint qui échoue sur une couleur en dur d'exemple, build Storybook en CI, `/storybook/` servi en production avec `noindex`.

- [x] **T-06b Design system : superpositions** (dép. T-06a)
  Modal, BottomSheet, Toast, ActionIcon (gestion du focus, Échap, mouvement réduit), avec leurs stories et leur section du playbook (ADR-019).
  Tests : composants (clavier, focus piégé et rendu, axe).

- [x] **T-06c Design system : identité WoW** (dép. T-06a)
  `shared/domain/quality.ts` (`qualityFromLikes(likes, thresholds)`, seuils en paramètre), QualityBadge, ItemTooltip, QuestMarker, ImageScrim, WowImage (prop `src`, sans route `/img`), avec leurs stories et leur section du playbook (ADR-019 : un badge par palier de qualité, scrim sur fonds clair et sombre).
  Tests : U (qualité), composants (contraste d'ImageScrim avec fixtures blanche et noire, axe).

- [x] **T-07a Mise en page** (dép. T-06b)
  Layout, header partagé (une ligne ≥ 1180 px, barre d'onglets < 768 px, entrées pilotées par les flags : `07-design.md` § Header), footer, safe areas, lien d'évitement, focus visible, mouvement réduit.
  Stories : US-67 (structure), US-75.1, US-75.4. Tests : E (US-67.1, US-67.5–6, US-75.1).

- [x] **T-07b Bilingue** (dép. T-07a)
  @nuxtjs/i18n (`/` en, `/fr/` fr), détection, sélecteur, contrôle de complétude des clés.
  Stories : US-62.1–3. Tests : U (complétude), E (US-62.1–3).

- [x] **T-07c Client API et pages d'erreur** (dép. T-07a, T-02a)
  Client API typé `app/services/api` et gestion d'erreur commune, pages 404/500 avec identifiant de corrélation.
  Stories : US-69. Tests : E (US-69.1–2).

- [x] **T-07d Petites surprises** (dép. T-07c)
  Page 404 « uncharted zone » avec le bouton « Use Hearthstone » (identifiant de corrélation conservé), message console (logo ASCII et lien vers `/feedback`, une fois par session).
  Stories : US-79. Tests : U (message console émis une fois), E (US-79.1).

- [x] **T-08 Réglages du site et flags** (dép. T-05a)
  Module `settings` : lecture typée de `site_settings` (seuils de qualité, de modération, d'affichage, hero, editor's pick, flags), cache 60 s, valeurs par défaut de lancement (seuils 3/15/50/150, `moderation.reportsToHide` = 3, `features.inviteOnly` = true jusqu'à l'ouverture), exposition publique en lecture des valeurs non sensibles (`GET /api/settings/public`).
  Stories : US-56 (lecture), US-71.5. Tests : U (validation des réglages US-56.2), I.

- [x] **T-09a PWA : manifest et service worker** (dép. T-07b)
  @vite-pwa/nuxt `injectManifest` (ADR-008), manifest et icônes depuis `Logo.dc.html` (raccourcis MVP Upload, Search, Notifications ; pas de `share_target` avant T-66), stratégies de `03-architecture.md` § PWA (sans `/img`, ajouté en T-25b), page `/offline`.
  Stories : US-63.1, US-64.2–3. Tests : E (Chromium avec service worker ; installabilité vérifiée par ce test E2E, Lighthouse ne la mesurant plus, Q27).

- [x] **T-09b PWA : hors ligne, mise à jour, installation** (dép. T-09a)
  Bandeau hors ligne et actions désactivées, toast de mise à jour (`skipWaiting` à la demande), invitation discrète à l'installation.
  Stories : US-63.2–5, US-65. Tests : E.

- [x] **T-10a Consentement et analytics** (dép. T-07b)
  Panneau cookies conforme à `docs/legal/cookies.md`, chargement conditionnel de PostHog EU, Cloudflare Web Analytics.
  Stories : US-61, US-72 (mécanique). Tests : E (aucun appel PostHog ni cookie avant consentement, retrait).

- [x] **T-10b Pages légales** (dép. T-07b)
  Pages `/legal`, `/terms`, `/privacy`, `/cookies` depuis `docs/legal/*.md`, date de mise à jour, repli anglais.
  Stories : US-74.1. Tests : E.

## Phase 1 — Identité

- [x] **T-11a Identité : domaine et comptes** (dép. T-05b, T-08)
  Module `identity` (domain, application, infrastructure) : tables `users`, `sessions`, `email_tokens` ; règles de pseudo et de mot de passe ; hachage Argon2id `@noble/hashes` au format PHC (ADR-015) ; vérification HIBP ; port `Mailer` (Resend + fake).
  Tests : U (règles, hachage et vérification), I (contrat `Mailer`).

- [x] **T-11b Inscription et vérification d'email : API** (dép. T-11a, T-05c, T-10b)
  `POST /api/auth/signup`, `verify-email` : Turnstile, âge 15 ans et Terms (version acceptée enregistrée), limite de débit, consommateur `emails` (vérification, « compte existant ») et modèles EN/FR. Découpée le 22/11/2026 : renvoi et politique « email vérifié requis » en T-11e (il leur faut la session de T-12a), session ouverte à l'inscription en T-12a.
  Stories : US-01 (API). Tests : U, I (US-01.1–4, US-01.6–7).

- [x] **T-11e Renvoi de vérification et email vérifié requis** (dép. T-11b, T-12a)
  `POST /api/auth/resend-verification` (Turnstile, 3/h par compte, 10/h par IP), politique `requireVerified`.
  Stories : US-01.5, US-08 (politique ; appliquée et testée par les routes qui l'utilisent : T-21, T-41, T-40, Q46). Tests : U, I (US-01.5), U (politique).

- [x] **T-11c Inscription : écrans** (dép. T-11e, T-11d, T-07c)
  Page d'inscription conforme à `SignIn.dc.html` (widget Turnstile, erreurs par champ, message « Check your inbox ») ; en mode invitation, lien `?invite=` et refus de l'inscription avec le formulaire de liste d'attente (test E de T-11d, Q43). Découpée le 22/11/2026 : page de vérification en T-11f (Q47).
  Stories : US-01 (parcours), US-56.4. Tests : composants (US-01.3, US-01.6), E (US-01.1–2, US-01.7, US-56.4).

- [x] **T-11f Vérification d'email : écran** (dép. T-11c, T-12b)
  Page `/verify-email#<jeton>` (vérification, connexion, redirection), lien expiré ou invalide, boîte mail simulée des previews (`/__test/mailbox`) pour le parcours complet inscription → lien → connecté.
  Stories : US-01 (parcours). Tests : E (US-01.1, US-01.4–5).

- [x] **T-11d Mode bêta sur invitation** (dép. T-11b)
  Tables `beta_invites`, `waitlist_entries`, inscription refusée sans invitation, liste d'attente (`POST /api/waitlist`).
  Stories : US-56.4. Tests : U, I ; E avec l'écran d'inscription en T-11c (Q43).

- [x] **T-12a Sessions : API** (dép. T-11b)
  Sessions en base vérifiées à chaque requête via Hyperdrive sans cache (ADR-010, ADR-016), cookie scellé nuxt-auth-utils, rotation d'identifiant, `signin` / `signout`, `requireContext`, session ouverte par `verify-email` (US-01.1, Q44). Découpée le 22/11/2026 : verrouillage progressif en T-12c.
  Stories : US-03.1–2, US-03.4–5, US-01.1 (connexion par le lien). Tests : U, I.

- [x] **T-12c Verrouillage progressif de la connexion** (dép. T-12a)
  Turnstile exigé après 5 échecs en 15 min (compte ou IP), connexion par mot de passe bloquée 1 h après 20 échecs en 1 h, email d'alerte au titulaire (`rate_limit_counters`).
  Stories : US-03.3. Tests : U, I.

- [x] **T-12b Connexion et déconnexion : écrans** (dép. T-12a, T-11c)
  Page de connexion, redirection sûre, membre connecté dans l'en-tête, déconnexion avec vidage des caches du service worker (`CLEAR_USER_CACHES`). Découpée le 22/11/2026 : liste et révocation des sessions en T-12d.
  Stories : US-03.6, US-03.4 (client), US-64.4. Tests : U, E.

- [x] **T-12d Sessions : appareils** (dép. T-12b)
  Liste et révocation des sessions (`/api/me/sessions*`), résumé lisible de l'appareil, écran dans `/settings`.
  Stories : US-03 (sessions). Tests : I, E.

- [x] **T-13a Mot de passe oublié : API** (dép. T-12a)
  `POST /api/auth/password/forgot` (Turnstile, 3/h par email, 10/h par IP, ignorée en silence au-delà) et `POST /api/auth/password/reset` (lien valable 1 h, usage unique, toutes les sessions révoquées puis reconnexion), modèle d'email EN/FR. Découpée le 22/11/2026 : écrans et E2E en T-13b.
  Stories : US-04. Tests : U, I (US-04.1–4).

- [x] **T-13b Mot de passe oublié : écrans** (dép. T-13a, T-12b)
  Lien « Forgot password? » de la connexion, formulaire de demande conforme à `SignIn.dc.html`, page `/reset#<jeton>` (nouveau mot de passe, lien expiré ou utilisé avec lien pour recommencer).
  Stories : US-04 (parcours). Tests : composants, E (US-04.1–3 : oubli → reset → anciennes sessions invalides).

- [x] **T-13c Mot de passe oublié : suites de Q52** (dép. T-13a) — ajoutée le 22/11/2026
  Après un reset réussi : autres liens de reset annulés, email marqué vérifié, email « mot de passe modifié » EN/FR.
  Stories : US-04.5–6. Tests : U, I.

- [x] **T-14 OAuth Google** (dép. T-12b) — **action humaine** : client OAuth Google.
  State + PKCE, règles de liaison, bouton conforme à la charte Google.
  Stories : US-02.1–5. Tests : U, I (fournisseur factice), E.

- [x] **T-15 OAuth Battle.net** (dép. T-14) — **action humaine** : client Battle.net.
  Hôte global `oauth.battle.net`, `state` sans PKCE, absence d'email, logo officiel (Q7).
  Stories : US-02.6. Tests : I, E.

T-16 (pseudo et profil public : pseudos réservés, changement limité, redirections, page `/u/{pseudo}`, réseaux sociaux du profil) est découpée le 23/11/2026 en T-16a à T-16c.

- [x] **T-16a Profil public** (dép. T-12a, T-07c)
  `GET /api/users/{username}` et page `/u/{pseudo}` conforme à `Profile.dc.html` : avatar, bio, date d'inscription, statistiques (compteurs < 10 masqués), état vide des captures ; compte banni ou en suppression : 404 ; l'icône et l'onglet Profil mènent à `/u/{moi}` (Q49).
  Stories : US-05.3. Tests : U, I, E.

- [x] **T-16b Changement de pseudo** (dép. T-16a)
  `PATCH /api/me` (pseudo une fois tous les 30 jours), table `username_redirects` (301 de l'ancienne URL pendant 90 jours, purge au cron quotidien), `GET /api/usernames/{name}/availability` (contrôle en direct, moins de 500 ms).
  Stories : US-05.1, US-05.2, US-05.4. Tests : U, I, E.

- [x] **T-16c Réseaux sociaux du profil** (dép. T-16a)
  Table `user_social_links`, gabarits `shared/domain/social-links.ts`, affichage sur le profil (icônes maison, liens construits par le serveur, Discord à copier), liens masqués pour un compte sanctionné ou de moins de 7 jours. La saisie arrive avec T-17a.
  Stories : US-82.4–5. Tests : U, I.

T-17a (réglages du compte : bio, langue, mot de passe, réseaux sociaux) est découpée le 23/11/2026 en T-17a, T-17c et T-17d ; T-17b garde son numéro.

- [x] **T-17a Réglages du compte : bio et langue** (dép. T-16)
  `/settings` : bio (≤ 300 caractères, filtre d'insultes) et langue, par `PATCH /api/me`, enregistrées et visibles immédiatement.
  Stories : US-07.1. Tests : U, I, E.

- [x] **T-17c Changement de mot de passe** (dép. T-17a)
  `POST /api/me/password` avec l'ancien mot de passe (réauthentification), règles et HIBP de l'inscription, autres sessions révoquées.
  Stories : US-07.3. Tests : U, I, E.

- [x] **T-17d Saisie des réseaux sociaux** (dép. T-17a, T-16c)
  `/settings` : réseaux sociaux (`PUT /api/me/social-links`, liste complète, validation par réseau, site web en `https://` seul, 20/h par compte).
  Stories : US-82.1–3. Tests : U, I, E (saisie puis affichage).

- [x] **T-17b Réglages du compte : email** (dép. T-17a, T-14)
  Changement d'email avec confirmation : lien à la nouvelle adresse, alerte à l'ancienne, mot de passe actuel exigé s'il existe ; ajout d'un premier email pour un compte Battle.net (Q55).
  Stories : US-07.2. Tests : U, I, E.

- [x] **T-17e Réglages du compte : comptes liés** (dép. T-17a, T-14)
  Comptes Google et Battle.net liés dans `/settings`, déliaison (`DELETE /api/me/oauth/{provider}`) refusée s'il ne resterait aucun moyen de connexion.
  Stories : US-07.4. Tests : U, I, E.

- [x] **T-18a Autorisation déclarative** (dép. T-12a)
  Politiques d'autorisation déclarées par use case (refus par défaut), harnais de **matrice d'autorisation** généré depuis l'inventaire des routes (`08-securite.md` annexe B).
  Stories : US-55 (règles). Tests : U, I (matrice).

- [x] **T-18b Double authentification du staff : serveur** (dép. T-18a)
  TOTP obligatoire après tout mode de connexion (`POST /api/auth/mfa/setup`, `/verify`, `/challenge`), secret chiffré AES-GCM, 10 codes de secours, `sessions.mfa_verified_at` (nouvel identifiant de session), sessions staff de 12 h, `requireRole` exige le TOTP, 5 échecs / 15 min.
  Stories : US-55.2, US-55.5. Tests : U, I. **Action humaine** : secret `MFA_ENCRYPTION_KEY` en production.

T-18d, T-18e et T-18c : en tête de la phase 5 (règle 1).

## Phase 2 — Catalogue et publication

- [x] **T-20a Catalogue : versions du jeu et tags** (dép. T-05a)
  Module `catalog` : versions du jeu (EN/FR, ordre, archivage), tags (normalisation, suggestion), `GET /api/game-versions`, `GET /api/tags/suggest`.
  Stories : US-11.1 (API ; la suggestion de zones est en T-20b). Tests : U (normalisation), I.

- [x] **T-20b Catalogue : dictionnaire des zones** (dép. T-20a)
  Import `docs/seed/zones.csv`, alias, suggestion EN/FR avec `pg_trgm` et `unaccent`, `GET /api/zones/suggest`.
  Stories : US-57.2, US-11.1 (API), US-11.2, US-62.4. Tests : I (suggestion « Hurl », « Stormw », « SW »).

- [x] **T-21 Demande d'upload** (dép. T-18a, T-20a, T-05c)
  Module `media` : `requestUploadUrl` (politiques, quotas, URL présignée du bucket privé signée sur taille et type), `completeUpload` (idempotent, contrôle `R2.head`), nettoyage des orphelins (cron horaire).
  Stories : US-10.1–2, US-10.5–7, US-08.1 (email vérifié requis). Tests : U, I, contrat `ObjectStorage`, E (PUT navigateur réel sur la preview : CORS et CSP).

- [x] **T-22a Suppression des métadonnées** (dép. T-01b)
  Traitement d'octets pur dans `media/domain` (ADR-011) : JPEG (APP1, APP3–APP13, APP15, COM retirés ; APP0, ICC, APP14 conservés), PNG (`eXIf`, `tEXt`, `iTXt`, `zTXt`, `tIME`), WebP (`EXIF`, `XMP ` et drapeaux `VP8X`), refus d'une orientation ≠ 1, calcul de la taille finale.
  Stories : US-14.1 (suppression des métadonnées). Tests : U (corpus `tests/fixtures/images` et `malicious` : pixels identiques, aucune métadonnée, ICC conservé ; JPEG Display P3 et APP14, PNG `iCCP`, WebP `VP8X` avec EXIF).

- [x] **T-22b Traitement des captures** (dép. T-21, T-22a)
  Consommateur `photo-process` (ADR-011, ADR-012, résultats T-00a–c) : octets magiques, `IMAGES.info()`, original nettoyé écrit en deux passes (`FixedLengthStream`), variantes écrites une fois (PNG 64 temporaire, JPEG 1200, WebP 400/800/1200/2400), luminance, idempotence, retries et DLQ.
  Stories : US-14.1–2 (sans l'appel à la modération), US-14.5–6, US-10.3–4, US-10.8 (Q68). Tests : I (double livraison), charge (US-14.5).

- [x] **T-23a Notifications : module** (dép. T-12a, T-05b)
  Module `notifications` : création via événements, regroupement des likes, préférences par type, purge à 6 mois.
  Stories : US-35.1–2, US-35.4–5, US-07.5. Tests : U (regroupement, préférences), I.

- [x] **T-23b Notifications : cloche et Quest log** (dép. T-23a, T-07c)
  Compteur de non-lus, page « Quest log », lecture unitaire et globale.
  Stories : US-35.3. Tests : E.

- [x] **T-24 Modération automatique** (dép. T-22b, T-23a, T-08)
  Port `ModerationProvider` (Sightengine + fake), appelé par `photo-process` avec le JPEG 1200 après les variantes, seuils depuis `site_settings`, retries, historique `moderation_decisions`, notification de l'auteur (capture publiée, en revue, refusée ou en échec de traitement).
  Stories : US-50, US-14.1 (appel de la modération), US-14.3, US-10.3 (notification) (Q68). Tests : U (seuils), I (pannes), E (fichier NSFW de fixture refusé).

- [x] **T-25a Service des images** (dép. T-22b)
  Routes `/img/{id}/{w}` et `/img/{id}/og.jpg` (variantes lues dans R2 sans transformation, largeurs fixes, captures publiées uniquement, API Cache), aperçu privé `?preview=1` pour l'auteur et les modérateurs, masquage = variantes dans `trash/` + purge par URL.
  Stories : US-14.4, US-68.3. Tests : I (largeur invalide = 404, capture non publiée = 404 publiquement et 200 pour l'auteur).

- [x] **T-25b Images dans l'interface et « My captures »** (dép. T-25a, T-06c, T-09a)
  `WowImage` branché sur `/img` (`srcset`, `sizes`, dimensions, texte alternatif), règles du service worker pour `/img`, page « My captures » avec statuts.
  Stories : US-64.1, US-64.5–6, US-75.3. Tests : E.

T-26a (formulaire d'upload) est découpée le 25/11/2026 : le serveur des détails passe dans T-26d, faite avant ; T-26a garde le formulaire et son numéro.

- [x] **T-26d Détails d'une capture côté serveur** (dép. T-21, T-20b)
  Contrat de `complete` étendu (description, texte alternatif, légende, zone ou zone libre, heure en jeu, réglages, personnage, tags), filtre d'insultes sur tous les textes, tags normalisés et créés par le catalogue, zone résolue ; tables `photo_metadata` et `photo_tags`, colonnes `photos.description` et `alt_text`.
  Stories : US-11.1–3, US-11.5. Tests : U, I.

- [x] **T-26a Formulaire d'upload** (dép. T-21, T-24, T-25b, T-20b, T-26d)
  Page `/upload` conforme à la maquette : sélection, validation client (règles `shared/domain`), progression et reprise, champs, zone et tags en autocomplétion, légende, texte alternatif, case de consentement (JPEG, PNG, WebP).
  Stories : US-10 (parcours), US-11. Tests : composants, E (JPEG de bout en bout ; aucune violation CSP).

- [x] **T-26b Conversion dans le navigateur** (dép. T-26a)
  TGA → PNG ; au-delà de 20 Mo : WebP sans perte puis JPEG 95 4:4:4 avec avertissement ; Web Worker et encodeurs WebAssembly libwebp et MozJPEG chargés à la demande ; échec mémoire géré.
  Stories : US-10.9–10. Tests : U (choix de la chaîne), E (TGA de bout en bout ; PNG 5K2K de 25 Mo → WebP sans perte ; TGA 8K → JPEG 95 avec avertissement).

- [x] **T-26c Point focal et aperçu** (dép. T-26a)
  Point focal, aperçu en direct du recadrage.
  Stories : US-13. Tests : composants, E.

T-27 (modifier et supprimer une capture) est découpée le 25/11/2026 en T-27a (serveur) et T-27b (écran) ; le retrait d'une capture supprimée d'un concours passe dans T-64b, et des collections dans T-61.

- [x] **T-27a Modifier et supprimer une capture : serveur** (dép. T-26a)
  `PATCH` et `DELETE /api/photos/{id}` : champs envoyés seuls modifiés, filtre d'insultes, point focal, zone et tags ; suppression : original et variantes dans `trash/`, purge des adresses `/img`, ligne supprimée ; l'auteur seul (403 publiée, 404 sinon), suspendu : suppression permise, modification refusée.
  Stories : US-12.1–3, US-13.1. Tests : U (propriété), I (IDOR).

- [x] **T-27b Modifier et supprimer une capture : écran** (dép. T-27a, T-25b)
  Actions « Edit » et « Delete » (confirmation) dans « My captures », formulaire de modification (champs et point focal de l'upload).
  Stories : US-12.1–2. Tests : composants, E.

T-28 (avatar) est découpée le 25/11/2026 en T-28a (serveur) et T-28b (écran).

- [x] **T-28a Avatar : serveur** (dép. T-17a, T-24, T-25a)
  Upload présigné dédié (2 Mo, carré), message `avatar-process` sur la file `photo-process`, variantes WebP 64/128/256 écrites une fois, modération automatique, ancien avatar conservé jusqu'à validation, route `/avatar/{userId}/{version}/{size}`.
  Stories : US-07.6. Tests : U, I.

- [x] **T-28b Avatar : écran** (dép. T-28a)
  Recadrage carré dans le navigateur, envoi depuis `/settings`, composant `UiAvatar` (initiale par défaut) dans l'en-tête et le profil, URL de l'avatar dans `MeResponse` et `ProfileResponse`.
  Stories : US-07.6, US-05.3. Tests : composants, E.

## Phase 3 — Découverte

T-30 (galerie et PLP) est découpée le 25/11/2026 en T-30a (serveur), T-30b (grille) et T-30c (filtres) ; les tâches qui dépendent de T-30 attendent les trois.

- [x] **T-30a Galerie : serveur** (dép. T-25b, T-08)
  Module `gallery` : requêtes de grille par version, filtres (zone, moment de la journée, qualité minimale), tris (récent, populaire, téléchargements), pagination par curseur, `GET /api/photos` ; compteurs `likes_count` et `downloads_count` et index de grille.
  Stories : US-20.1, US-20.3, US-20.4. Tests : U, I (pagination stable).

- [x] **T-30b Galerie : grille** (dép. T-30a)
  PLP `/v/{version}` : bandeau et versions, grille masonry, défilement infini et « You've seen everything », 404, état vide « Be the first » ; « Explore » ouvre la PLP.
  Stories : US-20.1, US-20.2, US-20.4, US-70.5. Tests : composants, E.

- [x] **T-30c Galerie : filtres** (dép. T-30b)
  Filtres de la PLP dans l'URL (barre dès 768 px, bottom sheet plein écran en dessous), infobulle de qualité « ? ».
  Stories : US-20.3, US-71.1. Tests : composants, E.

T-31a (page photo) est découpée le 26/11/2026 en T-31a (serveur) et T-31c (écran) ; T-31b attend les deux.

- [x] **T-31a Page photo : serveur** (dép. T-30)
  `GET /api/photos/{id}` : capture publiée seulement (404 sinon), détails, version, zone, tags, auteur et son avatar, likes et qualité, mis en cache en bordure.
  Stories : US-25.1. Tests : U, I.

- [x] **T-31c Page photo : écran** (dép. T-31a)
  PDP `/p/{id}`, infobulle façon objet, badge de qualité avec son seuil et les likes manquants, Open Graph, Twitter Card, `ImageObject` ; les tuiles de la grille mènent à la PDP.
  Stories : US-25.1, US-71.2. Tests : U, composants, E.

T-31b (navigation entre captures) est découpée le 26/11/2026 en T-31b (serveur) et T-31d (écran) ; les tâches qui dépendent de T-31b attendent les deux.

- [x] **T-31b Navigation entre captures : serveur** (dép. T-31c)
  `GET /api/photos/{id}/related` : capture précédente et suivante de sa version, bloc « More from » avec replis (« Similar captures », même zone, « Latest in {version} »).
  Stories : US-67.2, US-70.1–2. Tests : U, I.

- [x] **T-31d Navigation entre captures : écran** (dép. T-31b)
  Boutons précédent / suivant, swipe et flèches du clavier, bloc « More from » de 4 miniatures, bottom sheet au toucher pour le badge de qualité.
  Stories : US-67.2–3, US-70.1–2. Tests : composants, E.

T-32 (page d'accueil) est découpée le 26/11/2026 en T-32a (serveur), T-32b (écran) et T-32c (captures d'écran du manifest) ; les tâches qui dépendent de T-32 attendent les trois.

- [x] **T-32a Page d'accueil : serveur** (dép. T-30, T-08, T-31a)
  `GET /api/home` : hero choisi par l'admin ou repli, « Capture of the week » et ses replis (7 jours, 30 jours, de tous les temps, Editor's pick), dernières captures de toutes les versions.
  Stories : US-24.1–2, US-70.4. Tests : U (replis), I.

- [x] **T-32b Page d'accueil : écran** (dép. T-32a)
  Hero avec voile et header transparent, « Capture of the week », onglets de version, dernières captures, bandeau de quête (masqué tant que `features.contests` est désactivé).
  Stories : US-24, US-70.4. Tests : composants, E.

- [x] **T-32c Captures d'écran du manifest PWA** (dép. T-32b) — action humaine (vraies captures du jeu). Faite le
  07/12/2026 sur la production : l'accueil (héros) et « Swimming by night » d'Adrien, choix d'Adrien.
  Home et PDP, 2 `narrow` et 2 `wide` (Q35), produites par un script Playwright sur une base garnie de vraies captures.
  Stories : aucune (l'installabilité est couverte par T-09a, Q35). Tests : —.

T-33a (moteur de recherche) est découpée le 26/11/2026 en T-33a (moteur) et T-33c (fautes de frappe et recherche sans résultat) ; T-33b attend les deux.

- [x] **T-33a Recherche : moteur** (dép. T-30, T-20b)
  ADR-007 : `search_vector`, résolution des zones par nom et alias, tags, score, tris pertinence / récence / popularité, `GET /api/search`.
  Stories : US-21.1, US-21.4, US-21.7. Tests : U, I (jeu de données de recherche).

- [x] **T-33c Recherche : fautes de frappe et sans résultat** (dép. T-33a)
  Tolérance aux fautes (trigrammes, « Showing results for … »), index trigrammes, suggestions orthographiques, tags populaires et dernières captures pour une recherche sans résultat.
  Stories : US-21.2, US-21.6. Tests : U, I.

- [x] **T-33b Recherche : écran** (dép. T-33a, T-33c)
  Autocomplétion, filtres, page sans résultat.
  Stories : US-21 (parcours). Tests : E.

T-34 est découpée le 26/11/2026 en T-34a (serveur) et T-34b (écran).

- [x] **T-34a Téléchargement HD : serveur** (dép. T-31a)
  `POST /api/photos/{id}/download` : URL présignée 5 min (`attachment`), déduplication du compteur (table `downloads`), 100/h/compte, purge des téléchargements de plus de 30 jours.
  Stories : US-23.1, US-23.3. Tests : U, I.

- [x] **T-34b Téléchargement HD : écran** (dép. T-34a)
  Bouton Télécharger de la page photo, reprise après connexion ; Q18.
  Stories : US-23 (parcours). Tests : E.

T-35 est découpée le 26/11/2026 en T-35a (sitemap, robots, contenus retirés) et T-35b (métadonnées des pages).

- [x] **T-35a SEO : sitemap et robots** (dép. T-31a)
  Sitemap (index par lots de 10 000, cron quotidien, R2), robots, `noindex` des previews, 404/410 des contenus retirés.
  Stories : US-25.2–4. Tests : U, I, E.

- [x] **T-35b SEO : métadonnées des pages** (dép. T-35a)
  Titre, description, canonique et `hreflang` des pages publiques (accueil, PLP, profils, recherche, pages légales).
  Stories : US-25 (parcours). Tests : E.

## Phase 4 — Communauté et qualité

T-40 est découpée le 26/11/2026 en T-40a (serveur) et T-40b (écran) ; « T-40 » dans une dépendance vaut T-40b.

- [x] **T-40a Likes et qualité : serveur** (dép. T-31a, T-23a)
  Like idempotent, interdiction de l'auto-like, limites, recalcul de qualité, notification de palier (une fois par palier).
  Stories : US-30.1, US-30.2, US-30.3, US-30.5, US-30.6, US-71.4, US-08.2 (like permis sans email vérifié). Tests : U, I (concurrence).

- [x] **T-40b Likes et qualité : écran** (dép. T-40a)
  Bouton Like de la page photo (état liké, désactivé sur sa propre capture, invitation à se connecter).
  Stories : US-30 (parcours). Tests : E.

T-41 est découpée le 27/11/2026 en T-41a (serveur) et T-41b (écran) ; « T-41 » dans une dépendance vaut T-41b.

- [x] **T-41a Commentaires : serveur** (dép. T-31a, T-23a)
  API des commentaires : texte brut, filtre d'insultes (Q8), édition 15 min, suppression, limites, Turnstile des comptes récents.
  Stories : US-31.1, US-31.2, US-31.3, US-31.4, US-31.5, US-08.1 (email vérifié requis). Tests : U, I.

- [x] **T-41b Commentaires : écran** (dép. T-41a)
  Section des commentaires de la page photo : formulaire, liste paginée, édition, suppression, état vide.
  Stories : US-31 (parcours). Tests : E (dont XSS).

- [x] **T-42 Partage** (dép. T-31a)
  `navigator.share`, menu de repli, événement analytics.
  Stories : US-32, US-72.1. Tests : E.

T-43 est découpée le 27/11/2026 en T-43a et T-43b : le profil n'affiche pas encore ses captures (`GET /api/users/{username}/photos`, US-05.3), prérequis de la progression.

- [x] **T-43a Pédagogie de la qualité : notification et aide** (dép. T-40)
  Survol/tap des badges (fait en T-31c), notification de première capture, page `/help/quality`.
  Stories : US-71.2–3. Tests : U, E.

- [x] **T-43b Captures du profil et progression** (dép. T-43a)
  `GET /api/users/{username}/photos` et grille du profil (US-05.3), barre de progression vers le palier suivant sur ses propres captures (07 § Qualité, point 6).
  Stories : US-05.3. Tests : U, I, E.

- [x] **T-44 États vides complets** (dép. T-40, T-32)
  Compteurs masqués sous 10, badge « New », tous les replis restants ; test E2E sur base vierge.
  Stories : US-70. Tests : U, E.

## Phase 5 — Modération, administration, conformité

- [x] **T-18d Double authentification du staff : pages** (dép. T-18b)
  Page de configuration (QR code, secret, 10 codes de secours affichés une fois) et page de défi après connexion ; `GET /api/me` indique l'état MFA ; seed : modérateur avec TOTP de test.
  Stories : US-55.2, US-55.5. Tests : C, E (connexion OAuth puis TOTP exigé ; code de secours ; code réutilisé refusé).

- [x] **T-18e Réauthentification, alerte et commandes staff** (dép. T-18b)
  `POST /api/auth/reauth` (`sessions.reauth_at`, < 5 min), alerte aux admins au blocage du TOTP, commandes `pnpm admin:promote` (premier admin) et `pnpm admin:reset-mfa` (sessions révoquées, journalisé).
  Stories : US-55.4, US-55.5. Tests : U, I. **Action humaine** : exécuter `admin:promote` en production après le premier déploiement.

- [x] **T-18c Rôles, audit et squelette d'admin** (dép. T-18d, T-18e)
  Promotion et rétrogradation, écriture de l'`audit_log`, squelette `/admin` (accès MFA).
  Stories : US-55, US-58.1. Tests : I, E.

- [x] **T-50 Signalements** (dép. T-41)
  Motifs, signalement de profil, masquage automatique limité aux signalements de comptes éligibles (vérifiés depuis plus de 7 jours, non sanctionnés).
  Stories : US-51. Tests : U, I, E.

T-51 est découpée le 01/12/2026 en T-51a, T-51b, T-51c et T-51d : une décision doit aussi déplacer les images (`trash/`, purge du cache, 03 § Pipeline image 6) et porter jusqu'à l'auteur son motif, sa règle et la voie de recours ; l'annulation d'une décision automatique doit régénérer des variantes supprimées.

- [x] **T-51a File de modération et décisions : API** (dép. T-50, T-18c)
  `GET /api/admin/moderation/queue` (contenus `pending_review`, `hidden` et signalés non traités, profils signalés, du plus ancien au plus récent, scores et signalements), `POST /api/admin/moderation/decisions` (publier, masquer, supprimer une capture ; publier, masquer un commentaire ; classer un profil) : motif et règle obligatoires (Digital Services Act), signalements traités, `audit_log`, images déplacées ou restaurées, notification de l'auteur avec motif, règle, automatisation et **voie de recours par email** (recours traités à la main au MVP, 20/11/2026) ; le masquage automatique de T-50 déplace aussi les images. Recours dans l'application : T-71 (v1.x).
  Stories : US-52.1–3. Tests : U, I.

- [x] **T-51b File de modération et décisions : écran** (dép. T-51a)
  Écran `/admin/moderation` : file, aperçu, scores, signalements, formulaire de décision (motif, règle).
  Stories : US-52.1–2. Tests : C, E.

- [x] **T-51c Annulation d'une décision** (dép. T-51b)
  Retrouver une capture supprimée (recours par email : son adresse ou son identifiant), voir ses scores bruts, annuler la décision : original et variantes ramenés de `trash/`, variantes manquantes régénérées (rejet automatique), capture republiée, journalisée, auteur notifié. Impossible après la purge de `trash/` (30 jours).
  Stories : US-52.6. Tests : U, I, C, E.

- [x] **T-51d Liens de réseaux sociaux abusifs** (dép. T-51b)
  Depuis la file (profil signalé), effacement d'un lien jugé abusif : audité, notifié avec son motif et sa règle.
  Stories : US-82.6. Tests : U, I, C, E.

T-52 est découpée le 01/12/2026 en T-52a et T-52b : l'avertissement et la suspension (modérateurs) d'un côté, le bannissement (admin et réauthentification, empreintes contre la réinscription) de l'autre.

- [x] **T-52a Sanctions : avertissement et suspension** (dép. T-51d)
  Avertissement et suspension de 1 à 90 jours avec motif depuis la file (profil signalé), historisés (`sanctions`, `audit_log`) et notifiés ; un compte suspendu ne publie, ne like, ne commente ni ne participe plus jusqu'à la fin, levée automatique à l'échéance ; levée anticipée par un modérateur.
  Stories : US-53.1, US-53.2. Tests : U, I (matrice avec rôle suspendu), C, E.

- [x] **T-52b Sanctions : bannissement** (dép. T-52a)
  Bannissement et levée par un admin réauthentifié, sessions révoquées, captures masquées, notification par email ; `banned_identities` (1 an) contre la réinscription par email ou OAuth, refus neutre journalisé.
  Stories : US-53.1, US-53.3, US-53.4, US-53.5. Tests : U, I, E.

- [x] **T-53a Back-office : catalogue** (dép. T-18c, T-20b)
  Écrans `/admin` des versions du jeu et de la file des zones à valider (fusion).
  Stories : US-54, US-57.1. Tests : I, E.

- [x] **T-53b Back-office : réglages et audit** (dép. T-18c, T-08)
  Réglages du site et flags (réauthentification), consultation du journal d'audit.
  Stories : US-56, US-58.2. Tests : U, I, E.

- [x] **T-53c Back-office : invitations** (dép. T-18c, T-11d)
  Invitations nominatives et liste d'attente.
  Stories : US-56.4 (admin). Tests : I, E.

- [x] **T-54a Signalement de bug : réception** (dép. T-12a, T-05c)
  Module `feedback` : formulaire et `POST /api/bug-reports`, Turnstile, honeypot, délai de 3 s, limites de débit, contenu (longueur, liens, insultes), capture jointe, empreinte des doublons, disjoncteur.
  Stories : US-60 (réception). Tests : U, I, E.

- [x] **T-54b Signalement de bug : GitHub et admin** (dép. T-54a, T-18c) — **action humaine** : dépôt privé et GitHub App (Q10) ; code livré, étapes de création dans sa PR.
  Consommateur `feedback` : réencodage de la capture, issue GitHub échappée (Markdown neutralisé, mentions désactivées, aucune donnée personnelle), compteur « +1 » des doublons ; écran admin « marquer spam ».
  Stories : US-60 (envoi, admin). Tests : U (échappement), I (fake GitHub), E.

- [x] **T-30d Galerie unique, la version devient un filtre** (dép. T-30c, T-32b) — décision Q107 du 01/12/2026
  Home et Explore sur toutes les versions, filtre de version facultatif ; `/v/{version}` devient la galerie filtrée ; specs réécrites (02 § Catégories, stories de la grille et de la home).
  Stories : US-20.1, US-20.4, US-20.5, US-24.2, US-70.5. Tests : U, C, E.

- [x] **T-55a Suppression de compte : demande** (dép. T-17b)
  `pending_deletion`, annulation par lien, écran et email de confirmation.
  Stories : US-09.1, US-09.3–4. Tests : U, I, E.

- [x] **T-55b Suppression de compte : purge** (dép. T-55a, T-27, T-28, T-41, T-40, T-52)
  Purge à J+30 (Queue `account-purge`) sur toutes les tables, R2 (captures et avatar) ; PostHog hors périmètre (Q109) ; pseudonymisation dans l'audit (ADR-021) ; empreinte `banned_identities` si banni ; test de cascade exhaustif (échoue si une table liée à `users` n'est pas couverte).
  Stories : US-09.2, US-09.5. Tests : U, I (cascade).

- [x] **T-56 Exploitation** (dép. T-04b)
  Runbooks `docs/runbooks/` : restauration (et test réel de restauration Neon + R2 `trash/`), incident (rotation des secrets, mode lecture seule), modération (contenus illicites, PHAROS, traitement des recours reçus par email) ; alertes de `03-architecture.md` § Observabilité ; workflow GitHub Actions planifié `pg_dump` chiffré vers R2.
  Tests : exercice de restauration documenté dans la PR.
  Fait : répétition sur la base de test locale ; **action humaine** restante (`restore.md` § Setup, `alerts.md` § Setup) : règle `trash/` 30 jours sur `ls-prod`, bucket et secrets de sauvegarde, rôle `ls_backup`, UptimeRobot, alerte Sentry, budgets, puis premier test réel de restauration (journal de `restore.md`).

- [x] **T-57a Durcissement : rétention** (dép. T-50 à T-55b) — T-57 « Durcissement et revue de sécurité » découpée le 03/12/2026 en T-57a à T-57e
  Purges quotidiennes manquantes de `03-architecture.md` § Crons : audit 2 ans par la fonction `purge_audit_log`, décisions, signalements traités et sanctions échues 1 an, bug reports 12 mois avec leur capture d'écran, invitations 30 jours après usage ou expiration ; liste d'attente : Q111.
  Tests : I.

- [x] **T-57b Durcissement : scan OWASP ZAP** (dép. T-57a)
  Workflow ZAP baseline hebdomadaire et avant chaque mise en production, sur une preview (en-têtes du jeton Access), alertes « High » bloquantes.
  Tests : ZAP.
  Fait : hebdomadaire sur la production, à la demande sur une preview ; blocage avant mise en production : Q112.

- [x] **T-57c Durcissement : performance** (dép. T-57a)
  Lighthouse CI sur la PLP et la PDP en plus de la home, budgets de poids (JS initial < 250 Ko transférés, Q113 ; home < 1,2 Mo), p95 des API publiques sur la preview.
  Stories : US-68. Tests : Lighthouse, E.

- [x] **T-57d Durcissement : accessibilité et CSP** (dép. T-57a)
  axe, clavier, cibles tactiles et 360 px sur chaque page publique (PDP comprise), aucune violation CSP en console sur home, PLP et PDP ; pièges de focus déjà couverts par les tests des modales.
  Stories : US-75. Tests : E.

- [x] **T-57f Durcissement : matrice d'autorisation complète** (dép. T-57a)
  Colonne « membre suspendu » (403 sur les routes qui publient, likent, commentent ou signalent) ajoutée à la matrice rejouée ; colonnes modérateur après TOTP et admin vérifiées (`admin-roles.test.ts`).
  Tests : I.

- [x] **T-57g Durcissement : mots de passe (ASVS E1, E2)** (dép. T-57f)
  12 caractères minimum pour tout nouveau mot de passe, bouton « Show » / « Hide » sur chaque champ mot de passe.
  Stories : US-01.1, US-01.8. Tests : U, C.

- [x] **T-57h Durcissement : comptes liés (ASVS E4, E5)** (dép. T-57g)
  Réauthentification de moins de 5 min pour retirer un lien Google ou Battle.net ; email au titulaire quand un compte
  Google ou Battle.net est relié ou retiré. Stories : US-07.7, US-07.8. Tests : U, C, I.

- [x] **T-57i Durcissement : JavaScript et LCP** (dép. T-57c) — Q113, Q114
  Sentry chargé à la première erreur (option 2 de Q113), zod hors du navigateur (option 3), puis budget JavaScript
  (250 Ko) bloquant dans `scripts/lighthouse.mjs` (219 Ko mesurés) ; le LCP (3,2 s) devient
  bloquant avec T-57k. Stories : US-68.1. Tests : U, Lighthouse.

- [x] **T-57j Durcissement : latence des API** (dép. T-57c) — Q114
  Worker placé près de la base (ADR-022 : placement explicite dans la région de Neon) ; p95 mesuré en temps de
  traitement du Worker (en-tête `Server-Timing`, previews seulement : depuis les runners américains, l'aller-retour vers
  Francfort coûte à lui seul ≈ 250 ms) et bloquant dans la CI. Lectures en parallèle essayées puis retirées : aucun
  gain mesuré. Stories : US-68.4. Tests : U, p95.

- [x] **T-57k Durcissement : LCP mobile** (dép. T-57j)
  L'image principale de l'accueil et de la page photo fixe le LCP (3,2 s en 4G simulée, contre 1 s sur une page de
  version) : préchargement de l'image LCP, variante plus légère en premier, puis LCP bloquant dans
  `scripts/lighthouse.mjs`. Stories : US-68.1. Tests : Lighthouse.
  Fait : styles de la page intégrés au HTML, image d'en-tête 4:5 de 30 Ko sur mobile ; accueil 2,29 s et page de
  version 1,00 s, bloquants ; page photo 2,73 s depuis les runners américains (2,0 s depuis la France), en
  avertissement : Q115. L'image de la page photo est déjà découverte dans le HTML, priorisée et non différée.

- [x] **T-57e Durcissement : revue ASVS niveau 2** (dép. T-57b, T-57c, T-57d, T-57f, T-57g, T-57h) — **action humaine** : relecture et validation par Adrien
  Checklist OWASP ASVS niveau 2 (V2, V3, V4, V5, V12, V13) remplie dans `docs/`, écarts corrigés ou listés.
  Fait : `docs/securite-asvs-l2.md`, validée par Adrien le 03/12/2026.

- [x] **T-57l Durcissement : purge de la liste d'attente** (dép. T-57a) — Q111
  Date du premier passage de `features.inviteOnly` à `false` enregistrée automatiquement (jamais écrasée) ; le cron
  quotidien supprime la liste d'attente 3 mois après cette date ; rien n'est supprimé tant qu'elle est vide.
  Tests : U, I.
  Fait : réglage `waitlist.openedAt` (hors admin) ; seules les inscriptions antérieures à l'ouverture sont purgées,
  celles d'un retour ultérieur au mode invitation restent.

- [x] **T-57m Durcissement : scan ZAP après chaque mise en production** (dép. T-57b) — Q112
  Scan baseline ajouté à `deploy-production` sur la version qui vient d'être déployée ; une alerte « High » rétablit
  la version précédente (`wrangler rollback`) et fait échouer le déploiement.
  Tests : ZAP.
  Fait : `zap.yml` réutilisable (`workflow_call`), appelé par `deploy-production` ; premier essai réel au prochain
  déploiement.

- [x] ~~**T-57n Réglages du site lisibles**~~ — abandonnée par Adrien le 07/12/2026. — mise de côté par Adrien le 04/12/2026 : `/admin/settings` affiche les clés
  et du JSON brut. Proposé : sections (qualité, modération, affichage, accueil, fonctionnalités), champs typés,
  interrupteurs avec confirmation pour `readonly` et `inviteOnly`, capture choisie par son lien pour le hero et
  l'Editor's pick, libellés EN/FR ; même validation serveur (US-56.1, US-56.2). Tests : C, E.

- [x] **T-57o Formulaire d'envoi : zone en deux listes, réglette graphique, lien vers les règles** — demandes
  d'Adrien du 04/12/2026. Zone : continent (Kalimdor, Royaumes de l'Est) puis zone de ce continent ; « Autre zone »
  garde la saisie libre avec suggestions (US-11.2, US-11.3). Colonne `zones.continent`, 18 zones ajoutées
  (`docs/seed/zones.csv`, noms FR à faire relire), `GET /api/zones`. Qualité graphique : réglette 1 à 10 comme
  « Base Game Quality », gardée en texte « n/10 ». « Community rules » : lien vers `/terms`, nouvel onglet.
  Tests : U, C, I, E.

- [x] **T-57q Formulaires de capture : sans texte alternatif, « Nom du personnage »** — demandes d'Adrien du
  04/12/2026. Le champ texte alternatif disparaît des formulaires et de l'API : le texte alternatif est toujours
  « {titre} — {zone}, captured by {auteur} » (US-75.3). La colonne `photos.alt_text` n'est plus lue ni écrite ;
  elle est supprimée par la migration de la tâche suivante (expand → migrate → contract). Libellé « Character
  name » / « Nom du personnage ». Tests : U, C, I.

- [x] **T-57p Faction du membre, zone préremplie** — demandes d'Adrien du 04/12/2026. Réglages : Alliance ou Horde
  (colonne `users.faction`, `PATCH /api/me`, lue par `GET /api/me/account`). Formulaire d'envoi : la liste des
  zones est toujours affichée ; continent par défaut celui de la faction (Horde : Kalimdor ; Alliance ou aucune :
  Royaumes de l'Est), zones par ordre alphabétique, la première choisie. Migration : suppression de
  `photos.alt_text` (fin de T-57q). Tests : U, C, I.

- [x] **T-57r Consentement aux emails d'annonce** — demande d'Adrien du 05/12/2026. Case facultative, non cochée,
  à l'inscription par email et à la fin d'une inscription OAuth ; date du consentement dans
  `users.announcements_accepted_at` (preuve, RGPD) ; retrait aussi simple que l'accord : case dans les réglages de
  notifications (`PATCH /api/me` `announcements`, lue par `GET /api/me/account`). Politique de confidentialité
  complétée (EN, FR). L'envoi des annonces viendra avec Resend (domaine). Tests : U, C, I.

- [x] **T-57ao Onglet « Aimées » du profil** — Q122 (US-05). Onglet « Aimées » visible du membre seul sur son propre profil (`GET /api/me/likes`). Tests : U, C.

- [x] **T-57an Commentaires comme la maquette** — Q122 (US-31). Commentaires en cartes, avatar à côté du formulaire,
  bordure de l'avatar et pseudo de l'auteur à la couleur de sa meilleure capture (exposée par l'API). Tests : U, C, I.

- [x] **T-57ap Hero de la home : particules, voiles, crédit** — Q99, Q123 (US-24.1, US-24.5 ; US-45.2 suspendue). Lucioles
  et poussière de lune en CSS sur le rai de lune, voiles allégés, crédit lié à la PDP d'AshBarrett. Tests : U, C, E.

- [ ] **T-57am Compteur de vues** — Q122 (US-20). `photos.views_count` (migration), balise client dédupliquée et
  limitée en débit, affichée sur la page capture. Tests : U, I, C.

- [ ] **T-57al Encart d'informations de la page capture** — Q122 (US-20, US-23). Titre Cinzel à la couleur de la
  qualité, zone et heure du jeu, réglages, personnage, dimensions, « Utiliser » en vert, légende en citation,
  publication, téléchargements et vues ; carte auteur ; étiquettes. Tests : C.

- [ ] **T-57ak Compteurs du profil et onglet « Aimées »** — Q122 (US-05). Captures, J'aime reçus, Captures
  légendaires ; Abonnés et Victoires derrière leurs drapeaux ; « Aimées » sur son propre profil seul. Tests : U, C, I.

- [ ] **T-57aj Info-bulle de qualité des galeries** — Q122 (US-71). Le « ? » des filtres ouvre une info-bulle au
  style des objets du jeu (titre Cinzel, qualité à gauche, seuil de j'aime à droite). Tests : C.

- [x] **T-57ai Fond de la connexion** — demande d'Adrien du 07/12/2026, Q122. Les écrans d'authentification
  (`AuthCard`) reprennent l'image du héros de l'accueil, assombrie, et la carte prend les couleurs des info-bulles.
  Tests : C (existants).

- [x] **T-57ah Encart des raretés de l'accueil** — demande d'Adrien du 07/12/2026 (Main mockup, Q90, US-71.1).
  « Captures earn their rarity » entre « Capture of the week » et les dernières captures : les cinq niveaux, leur forme,
  les likes requis lus dans les réglages publics, lien vers `/help/quality`. Tests : C.

- [x] **T-57ag Vérifications de production par workers.dev** — Q121. Le Bot Fight Mode de la zone bloque les
  runners GitHub (403) : smoke test, retour arrière et ZAP visent `legendary-shots.aleygues.workers.dev` (même
  Worker). Le déploiement du 06/12 avait été annulé pour cette raison.

- [x] **T-57af Événements PostHog et pages vues** — demande d'Adrien du 06/12/2026, Q120 (US-72.1). Les événements
  de 03 § Analytics branchés là où l'action réussit : `signup` (mot de passe, OAuth), `login`, `photo_uploaded`,
  `photo_liked`, `comment_posted`, `photo_downloaded`, `report_submitted` (seuls `photo_shared` et `bug_reported`
  l'étaient) ; `$pageview` à chaque page, modèle de route seul. Toujours après consentement. Tests : U, C.

- [x] **T-57ae Finitions d'Adrien** — modifications du 06/12/2026 reprises de son stash. Upload : erreur de version
  annoncée (`aria-describedby`), aperçu libéré au démontage ; ZoneField : erreur reliée au champ ; réponse aux
  commentaires : focus sur le champ, Turnstile de la réponse distinct ; recherche : branche morte retirée. Matrice
  d'autorisation : modérateur avec TOTP sur les routes admin (403 role), membre non vérifié (403 email_unverified).
  Sauvegarde : secret manquant détecté. `POST /share-target` dans la matrice de 08. Tests : C, I.

- [x] **T-57ad Tentatives de connexion simultanées** — Q119 (US-03.3). Le blocage par compte compte chaque
  tentative, réussie ou non, avant la vérification du mot de passe (compteur exact atomique) : des essais simultanés ne
  dépassent plus 20 par heure. Turnstile après 5 échecs inchangé. Tests : U.

- [x] **T-57ac Corrections de l'audit** — demande d'Adrien du 06/12/2026. Cache en bordure des images et avatars
  indexé sur le chemin seul (une query ne le contourne plus), code du cache partagé (`platform/edge-cache.ts`),
  `requiredSecret` unique (`platform/config.ts`), lecteur des réglages de modération gardé entre les lots (son cache de
  60 s sert enfin). Tentatives de connexion simultanées : Q119. Tests : U.

- [x] **T-57ab Zones de WoW Forever** — demande d'Adrien du 06/12/2026 (US-57.2, Q9). The Riverglades (Royaumes de
  l'Est), Shen'dralas et Mount Hyjal (Kalimdor) dans les listes du champ Zone ; Zephras Isle, île volante, sans
  continent (« Autre zone »). `docs/seed/zones.csv` et migration 0038 ; noms FR à relire (Q9). Tests : I.

- [x] **T-57aa Glisser-déposer et coller une image** — demande d'Adrien du 06/12/2026 (US-10.11). Sur le formulaire
  d'envoi, un fichier déposé sur l'encart « Votre fichier » ou une image collée (Ctrl+V) n'importe où sur la page est
  pris comme un fichier choisi ; un texte collé reste dans son champ. Tests : C.

- [x] **T-57z Couverture du profil** — demande d'Adrien du 05/12/2026, Q118 (US-05.5). Une de ses captures
  publiées en bandeau du profil, choisie depuis « Mes captures », retirée depuis le profil ; affichée tant qu'elle est
  publique. `users.cover_photo_id` (migration 0037, FK `set null`), `PATCH /api/me` `coverPhotoId`. Tests : U, C, I.

- [x] **T-57y Fils de réponses** (dép. T-57x) — demande d'Adrien du 05/12/2026, Q117 (US-31.4, US-31.8). Un niveau de
  réponses sous chaque commentaire, toutes dépliées ; répondre à une réponse la place dans le fil avec « @pseudo » ;
  l'auteur du commentaire répondu est notifié. Un commentaire supprimé qui a des réponses reste « [supprimé] » jusqu'à
  sa dernière réponse. `comments.parent_id`, `deleted_at` (migration 0036) ; purge de compte : les réponses des autres
  partent avec ses commentaires, compteurs suivis. Tests : U, C, I.

- [x] **T-57x J'aime sur les commentaires** — demande d'Adrien du 05/12/2026, Q116 (US-31.7). Un cœur et son
  compteur sous chaque commentaire, mêmes règles que le like d'une capture (membre non sanctionné, pas le sien, une
  fois, 120 par heure) ; ordre chronologique inchangé, aucune notification. `comment_likes`, `comments.likes_count`
  (migration 0035) ; `PUT/DELETE /api/comments/{id}/like` ; la liste dit au membre ce qu'il a aimé. Tests : U, C, I.

- [x] **T-57w Retouches mobiles** — retours d'Adrien du 05/12/2026 sur iPhone. Champs à 16 px sur écran tactile
  (iOS zoomait la page au focus et la laissait zoomée : défilement horizontal) ; titre de l'accueil plus petit sur
  téléphone et jamais sous le header ; « Publier une capture » et « Explorer la galerie » côte à côte ; page photo :
  téléchargement au-dessus de J'aime, Partager et Signaler sur une ligne, bouton plein écran petit en bas à droite ;
  marge en haut de la barre d'onglets ; croix pour effacer la recherche ; espace sous « Qualité minimum ». Tests : C.

- [x] **T-57v Image en plein écran** — demande d'Adrien du 05/12/2026, maquette Photo. Un clic sur l'image, ou son
  bouton « Plein écran » entre précédente et suivante, l'affiche en plein écran (variante 2400) dans un `<dialog>`
  natif (l'API Fullscreen n'est pas accordée aux images sur iPhone) ; Échap, un clic ou le bouton de fermeture la
  referment. Les flèches et le balayage ne changent pas de capture tant qu'un dialogue est ouvert. Tests : C.

- [x] **T-57u Commentaires sous l'image** — demande d'Adrien du 05/12/2026, maquette Photo. À partir de 1024 px, les
  commentaires sont dans la colonne de l'image, sous elle ; les détails et « Plus de » restent à côté. Sur
  téléphone, ils viennent après les détails et « Plus de ». Mise en page seule. Tests : E2E existants.

- [x] **T-57t Anglais par défaut, langue dans le header** — demande d'Adrien du 05/12/2026. Plus de détection de la
  langue du navigateur ni de cookie de langue : `/` est en anglais pour tous, la langue est celle de l'adresse
  (`/fr/…`) ; lien vers l'autre langue (EN / FR) dans le header, à toutes les largeurs. US-62.1, US-62.2 et Q33 mis à
  jour, politique cookies aussi. Tests : C, I, E.

- [x] **T-57s Emails aux couleurs du site** — demande d'Adrien du 05/12/2026. Chaque email transactionnel part aussi
  en HTML (fond sombre, carte, titre Cinzel, logo, lien en bouton doré, adresse du site), construit depuis le texte
  pour que les deux versions disent la même chose ; textes échappés, version texte toujours envoyée ; libellé du
  bouton par modèle (EN, FR). Tests : U.

- [x] **T-58a Domaine du site** (code : #195 ; réglages d'Adrien faits, secrets du Worker vérifiés le 07/12/2026) (dép. T-57e) — **action humaine** : `legendaryshots.cc` acheté par Adrien le
  05/12/2026 (Q3). Code : URL du site, expéditeur `noreply@legendaryshots.cc`, CORS R2 de production, smoke test
  et ZAP du déploiement sur le domaine ; une preview n'utilise jamais le domaine. Adrien : domaine personnalisé du
  Worker, URI de redirection OAuth (Google, Battle.net), nom d'hôte Turnstile, CORS R2 appliqué, domaine d'envoi
  Resend (SPF, DKIM, DMARC) et `RESEND_API_KEY`, `CF_ZONE_ID` et `CF_API_TOKEN_PURGE` ; étapes dans la PR.
  Tests : U.

- [x] **T-58 Recette MVP et bêta fermée** (recette faite par Adrien, corrections livrées en T-57ab à T-57ae ; Q11
  tranchée le 06/12/2026 ; mode invitation désactivé en production, constaté le 07/12/2026) (dép. T-57e) — **action humaine** : validation de Q6, Q7, Q8, Q11, Q13 ; registre des traitements et accords de sous-traitance signés (Q11). Q6, Q7, Q8, Q13 tranchées (03/12/2026) ; reste Q11.
  Exécution de tous les parcours de `11-strategie-de-tests.md` § 5 sur la preview de release, puis **bêta en production** avec `features.inviteOnly` (20 à 30 photographes, ≥ 200 captures ; jamais sur une preview, protégée par Access), correction des retours. **Action humaine avant l'ouverture** : domaine (Q3) branché sur le Worker de production (API Cache de `/img` active), WAF, règle de limitation et Bot Fight Mode de la zone (`08-securite.md` § 2, Q24), domaine d'envoi Resend (SPF, DKIM, DMARC), Resend Pro et Neon Launch actifs (`05-finops.md`), décision sur le plan Cloudflare Pro.

**Jalon : ouverture publique (désactivation du mode invitation).**

## Phase 6 — v1.x (chaque tâche livrée derrière son flag)

- [x] **T-60 Abonnements et fil** (dép. T-58) — US-33. Tests : U, I, E.
- [x] **T-61 Collections** (dép. T-58) — US-34 ; une capture supprimée quitte les collections (US-12.2). Tests : U, I, E.
- [x] **T-62 Récap email hebdomadaire** (dép. T-58) — US-36. Tests : U, I.
- [x] **T-63 Classement** (dép. T-58) — `leaderboard_snapshots`, cron 5 min, « Your best ». US-22, US-70.3. Tests : U, I, E.
- [x] **T-64a Concours : modèle et cycle de vie** (dép. T-63) — machine à états, cron idempotent, back-office. US-40, US-44, US-46. Tests : U (horloge simulée), I.
- [x] **T-64b Concours : participation** (dép. T-64a) — US-41, US-12.4 (capture supprimée : participation retirée, mention « capture removed »). Tests : U, I, E.
- [x] **T-64c Concours : score et anti-triche** (dép. T-64b) — table `contest_like_signals` alimentée seulement pour les likes sur une participation d'un concours ouvert, `ip_hash` = HMAC par concours (clé dérivée de `CONTEST_IP_KEY` et de l'id du concours), préfixe `/64` en IPv6, alerte seulement au-delà de 10 likes comptés, purge 30 jours après `closed`. US-42, US-43. Tests : U, I.
- [x] **T-64d Concours : résultats et archives** (dép. T-64c) — badges, hero, bandeau de quête. US-45, US-47. Tests : U, I, E.
- [x] **T-65 Export de données** (dép. T-58) — US-06. Tests : U, I.
- [x] **T-66 Partage depuis Android** (dép. T-26a) — US-66. Tests : E.
- [x] **T-67 Publicité** (dép. T-58, Q2) — US-73, CSP conditionnelle. Tests : E.
- [x] **T-68 Soutien : dons ponctuels** (dép. T-58, Q20, Q21) — US-76, table `donations` créée en T-05a avec le flag désactivé. Tests : U, I, E.
- [x] **T-69 Soutien : badge et historique** (dép. T-68) — US-77, US-78. Tests : U, E.
- [x] **T-70 Versions des Terms** (dép. T-58) — publication d'une nouvelle version avec date d'effet à J+15 minimum, notification in-app et email, écran de réacceptation (`/api/admin/legal`, `/api/me/terms/accept`). Au MVP : version acceptée enregistrée à l'inscription, changements annoncés à la main par email (20/11/2026). US-74.2–3. Tests : U, I, E.
- [x] **T-71 Recours dans l'application** (dép. T-58) — table `appeals`, bouton « Appeal » sur la notification (6 mois, 20 à 2000 caractères, un recours par décision), traitement par un autre modérateur. Au MVP : recours par email, traités à la main (20/11/2026). US-52.4–5. Tests : U, I, E.
- [ ] **T-72c Easter eggs : recherche, AFK, terminal** (dép. T-72) — commandes de recherche sur `/search` (US-80.3), titre « <AFK> » après 5 min (US-80.5), message du terminal sans quête (US-81.1). Tests : U, E.
- [ ] **T-72d Easter eggs : logo** (dép. T-72c) — dix clics en 5 s sur le logo (US-80.4), accessoire de saison et bandeau « Happy birthday, Azeroth » le 23/11 (US-80.6). Tests : U, E.
- [ ] **T-72 Easter eggs** (dép. T-58) — composable de détection de séquence (sans bloquer les touches), commandes de recherche, logo, AFK, dates, badge « Ninja Looter » (`user_badges`). US-80. Tests : U, E. **Rouverte** (correctifs A des specs du 14/12) : à recocher quand T-72c et T-72d sont fusionnées.
- [x] **T-73 Quête secrète : moteur** (dép. T-58, T-18c, T-05c) — module `secrets`, tables, `attempt` avec HMAC et limites, attribution badge et titre, Hall of Seekers. US-81.1–5, US-81.7. Tests : U, I, E.
- [ ] **T-74 Quête secrète : terminal, 404, mot de quête, back-office** (dép. T-73, T-72, T-53b). US-81.1, US-81.6, US-81.8 à US-81.11, US-80.1. Découpé en sous-tâches, une branche et une PR chacune. **Action humaine** : Adrien saisit la quête dans `/admin/secrets` et publie la capture (T-74e et T-74c). Les réponses et les indices ne figurent dans aucun fichier du dépôt : les tests utilisent une quête factice.
  - [ ] **T-74a Mot de quête et terminal** (dép. T-73) — composant `UiQuestWord` (story Storybook, a11y), ✦ du footer conditionné à `features.secrets` et à une quête active, intro du terminal avec `[[mot]]`, états (mauvaise réponse, indice suivant, visiteur, terminée, trop d'essais, aucune quête active). US-81.1, US-81.8, US-81.10. Tests : U, E.
  - [ ] **T-74b Page 404 au trésor** (dép. T-74a) — carte SVG avec le nom de lieu, présente sur toutes les 404, absente de la 500. US-81.11. Tests : U, E.
  - [ ] **T-74c Mot mis en valeur dans une légende** (dép. T-74a) — migration `photos.quest_highlight` (nullable), rendu sur la capture uniquement, saisie admin avec TOTP et audit. US-81.9. Tests : U, I, E.
  - [ ] **T-74d Objet Konami de la quête** (dép. T-74a) — nom de l'objet fourni par la quête active (repli « Legendary Shot » hors quête), en mot de quête dans les deux états. US-80.1, US-81.8. Tests : U, E.
  - [ ] **T-74e Back-office de la quête** (dép. T-74a, T-74b, T-74d) — **action humaine** : champs intro EN/FR (≤ 1000), nom de l'objet EN/FR, nom de lieu de la 404 dans `/admin/secrets`, migration `secret_quests`. US-81.6. Tests : I, E.
  - [ ] **T-74f E2E de la quête factice** (dép. T-74c, T-74d, T-74e) — ✦ masqué sans quête active, terminal avec intro, parcours complet d'une quête factice à 3 étapes, 404 avec le nom de lieu, mot mis en valeur, Konami avec le nom de l'objet. Tests : E.
