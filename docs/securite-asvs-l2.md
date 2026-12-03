# Revue OWASP ASVS 4.0.3 niveau 2 (T-57e)

Revue manuelle demandée par `08-securite.md` § 11 avant l'ouverture publique, sections V2, V3, V4, V5, V12 et V13.
Préparée par Claude le 03/12/2026 à partir du code et des tests ; **à relire et valider par Adrien** (action humaine).

Légende : ✅ conforme (preuve citée) · ⚠️ écart (à décider ou corriger) · ➖ sans objet.

## Écarts à trancher

| # | Exigence | Constat | Proposition |
|---|---|---|---|
| E1 | 2.1.1 mot de passe ≥ 12 caractères | La spec (US-01.1) et le code (`shared/domain/account-rules.ts`) acceptent 10 caractères | Passer à 12 (spec, message, tests) ; les comptes existants gardent leur mot de passe jusqu'au prochain changement |
| E2 | 2.1.12 afficher le mot de passe saisi | Aucun bouton « Show password » sur les champs | Revue ASVS (UiInput) |
| E3 | 12.4.2 analyse antivirus des fichiers déposés | Pas d'antivirus ; les images sont vérifiées par octets magiques, décodées et réencodées par le binding Images (ADR-011, ADR-012), les originaux ne sont jamais servis tels quels hors téléchargement présigné | Accepter le risque (réencodage + type et taille contrôlés), l'écrire ici |
| E4 | 3.3.4 / 2.5.5 avertir des changements sensibles | Changement de mot de passe : email `password_changed` ✅ ; changement d'email : les deux adresses ✅ ; ajout ou retrait d'un fournisseur OAuth : pas d'email | Ajouter l'email au retrait d'un lien OAuth (US-07.4), ou accepter |
| E5 | 4.1.3 / 4.3.1 réauthentification des actions sensibles | Bannissement, levée, rôles, réglages, suppression de compte : réauth < 5 min ✅ ; changement d'email avec mot de passe ✅ ; retrait d'un lien OAuth sans réauth | Exiger la réauth pour `DELETE /api/me/oauth/{provider}` |

Décisions d'Adrien (03/12/2026) : E1 mot de passe de 12 caractères et E2 bouton d'affichage du mot de passe (T-57g) ;
E5 réauth avant le retrait d'un lien OAuth et E4 email au titulaire à l'ajout comme au retrait d'un lien (T-57h) ;
E3 risque accepté, pas d'antivirus : seules des images sont acceptées (octets magiques, taille), elles sont décodées
et réencodées par le binding Images avant tout affichage, et l'original, servi tel quel au seul téléchargement, n'est
pas un exécutable.

## V2 Authentification

| Exigence | Statut | Preuve |
|---|---|---|
| 2.1.1 longueur ≥ 12 | ⚠️ E1 | 10 caractères aujourd'hui |
| 2.1.2 jusqu'à 64 caractères au moins | ✅ | 128 acceptés (`account-rules.ts`) |
| 2.1.3 pas de troncature | ✅ | Argon2id sur la chaîne entière (ADR-015) |
| 2.1.4 tout caractère Unicode | ✅ | aucune restriction de jeu de caractères |
| 2.1.5 / 2.1.6 changement avec l'ancien mot de passe | ✅ | `POST /api/me/password`, `change-password.test.ts` |
| 2.1.7 mots de passe compromis refusés | ✅ | HIBP k-anonymat (US-01.3), `hibp-breach-checker.ts` |
| 2.1.8 indicateur de robustesse | ⚠️ partiel | règle de longueur affichée sous le champ, mot de passe compromis refusé à l'envoi ; pas de jauge (recommandation, pas une obligation bloquante) |
| 2.1.9 pas de règle de composition | ✅ | aucune |
| 2.1.10 pas de rotation périodique | ✅ | aucune |
| 2.1.11 coller autorisé | ✅ | aucun blocage du presse-papiers |
| 2.1.12 afficher le mot de passe | ⚠️ E2 | |
| 2.2.1 anti-automatisation | ✅ | limites par compte et IP (`rate_limit_counters`), Turnstile après 5 échecs (US-03.3), verrouillage TOTP après 5 échecs (US-55.2) |
| 2.2.3 notification des changements | ⚠️ E4 | |
| 2.4.1 stockage du mot de passe | ✅ | Argon2id (ADR-015), jamais en clair ni journalisé |
| 2.5.1 / 2.5.2 récupération sans secret envoyé ni indice | ✅ | lien à usage unique, jeton dans le fragment de l'URL (US-04) |
| 2.5.4 pas de compte partagé ou par défaut | ✅ | aucun compte prévu par le code ; le seed n'existe qu'en local |
| 2.5.6 récupération sûre | ✅ | jeton haché, 1 h, usage unique (`reset-password.test.ts`) |
| 2.5.7 perte du second facteur | ✅ | 10 codes de secours, à usage unique (US-55.5) ; réinitialisation par un admin |
| 2.7 / 2.8 TOTP | ✅ | pas de 30 s, rejeu refusé (`mfa_last_step`), secret chiffré AES-GCM (`MFA_ENCRYPTION_KEY`) |
| 2.9 cryptographie de l'authentificateur | ➖ | pas de clé matérielle |
| 2.10 comptes de service | ✅ | aucun secret dans le code (gitleaks), secrets Cloudflare et GitHub |

## V3 Sessions

| Exigence | Statut | Preuve |
|---|---|---|
| 3.1.1 jeton jamais dans l'URL | ✅ | cookie scellé ; jetons d'email dans le fragment |
| 3.2.1 nouveau jeton à chaque connexion | ✅ | US-03.1 (`auth.test.ts`) |
| 3.2.2 / 3.2.3 entropie et stockage | ✅ | identifiant aléatoire 256 bits, haché SHA-256 en base (table `sessions`, ADR-010) |
| 3.3.1 déconnexion effective | ✅ | `revoked_at` posé, cookie effacé (US-03.4) |
| 3.3.2 expiration | ✅ | 30 jours glissants (US-03.5) |
| 3.3.3 fin des autres sessions après changement de mot de passe | ✅ | US-07.3 |
| 3.3.4 voir et fermer ses sessions | ✅ | `/settings`, US-03.7 |
| 3.4.1 à 3.4.5 attributs du cookie | ✅ | `__Host-`, `Secure`, `HttpOnly`, `SameSite=Lax`, `Path=/` |
| 3.5 jetons sans état | ➖ | sessions en base |
| 3.7.1 réauthentification avant action sensible | ⚠️ E5 | réauth < 5 min sur la plupart (`requireReauth`, matrice `member_reauth`) |

## V4 Contrôle d'accès

| Exigence | Statut | Preuve |
|---|---|---|
| 4.1.1 contrôle côté serveur | ✅ | politique déclarée dans chaque cas d'usage, refus par défaut ; matrice rejouée (`authorization-matrix.test.ts`) |
| 4.1.2 attributs non modifiables par le client | ✅ | rôle et statut lus en base à chaque requête |
| 4.1.3 moindre privilège | ✅ | rôle base `app_rw` sans UPDATE/DELETE sur l'audit (ADR-021) ; jetons Cloudflare limités |
| 4.1.5 échec sûr | ✅ | toute erreur non prévue devient un 500 générique sans détail |
| 4.2.1 accès direct aux objets (IDOR) | ✅ | ressources privées d'autrui → 404 (annexe B), colonne « suspendu » rejouée (T-57f) |
| 4.2.2 CSRF | ✅ | `SameSite=Lax`, contrôle `Origin` et `Sec-Fetch-Site` sur toute mutation (`server/middleware/origin.ts`) |
| 4.3.1 MFA de l'administration | ✅ | TOTP obligatoire pour le staff (US-55.2) |
| 4.3.2 pas de listage de répertoires | ✅ | R2 privé, originaux jamais publics |
| 4.3.3 seconde vérification des actions sensibles | ✅ | réauth admin (bannissement, rôles, réglages) |

## V5 Validation, assainissement, encodage

| Exigence | Statut | Preuve |
|---|---|---|
| 5.1.1 pollution de paramètres | ✅ | requêtes et corps validés par Zod strict (`strictObject`) |
| 5.1.3 / 5.1.4 validation par liste blanche, données structurées | ✅ | schémas Zod partagés (`shared/contracts`) |
| 5.1.5 redirections | ✅ | `safeRedirect` (chemins internes seulement), retours OAuth fixes |
| 5.2.1 à 5.2.5 assainissement HTML et gabarits | ✅ | aucun `v-html`, aucun Markdown interprété, texte échappé par Vue ; issues GitHub échappées (`github-format.ts`) |
| 5.2.6 SSRF | ✅ | aucune URL fournie par l'utilisateur n'est appelée par le serveur |
| 5.2.7 SVG | ✅ | refusé (JPEG, PNG, WebP, TGA seulement) |
| 5.3.1 à 5.3.3 encodage de sortie | ✅ | rendu Vue, en-têtes fixés par le serveur |
| 5.3.4 SQL paramétré | ✅ | Drizzle ; une seule construction brute (`ARRAY` des empreintes), réduite aux caractères hexadécimaux |
| 5.3.7 / 5.3.8 injections LDAP, OS | ➖ | aucune |
| 5.5.1 à 5.5.3 désérialisation | ✅ | JSON seulement, validé par Zod |

## V12 Fichiers et ressources

| Exigence | Statut | Preuve |
|---|---|---|
| 12.1.1 taille maximale | ✅ | 20 Mo, URL présignée à taille exacte, revérifiée (US-10.2, US-10.6) |
| 12.1.2 fichiers compressés | ✅ | images seulement, 33,2 Mpx et 7 680 px au plus (bombe de décompression) |
| 12.1.3 quota par utilisateur | ✅ | 20 envois par jour, 3 simultanés (US-10.5) |
| 12.2.1 type réel vérifié | ✅ | octets magiques et dimensions réelles au traitement (US-10.3) |
| 12.3.1 à 12.3.6 chemins | ✅ | clés générées par le serveur (UUID), jamais tirées du nom du fichier |
| 12.4.1 stockage hors racine web | ✅ | R2 privé ; servi par `/img` et `/avatar` avec type fixé et `nosniff` |
| 12.4.2 antivirus | ⚠️ E3 | |
| 12.5.1 / 12.5.2 pas d'exécution des fichiers déposés | ✅ | réencodés en WebP et JPEG ; téléchargement en `attachment` |
| 12.6.1 SSRF par fichier | ➖ | pas d'URL distante importée |

## V13 API

| Exigence | Statut | Preuve |
|---|---|---|
| 13.1.1 même encodage | ✅ | JSON UTF-8 partout |
| 13.1.3 pas de donnée sensible dans les URL | ✅ | jetons dans le fragment ou le corps |
| 13.1.4 autorisation à l'URI et à la ressource | ✅ | annexe B, cas d'usage |
| 13.1.5 type de contenu | ✅ | corps lus en JSON et validés ; multipart seulement pour les signalements de bug |
| 13.2.1 méthodes HTTP | ✅ | une méthode par fichier de route Nitro |
| 13.2.2 validation des corps | ✅ | Zod strict |
| 13.2.3 CSRF | ✅ | cf. 4.2.2 |
| 13.2.5 / 13.2.6 en-têtes | ✅ | nuxt-security : CSP à nonce, `frame-ancestors 'none'`, HSTS, `nosniff` |
| 13.3 SOAP, 13.4 GraphQL | ➖ | aucun |

## Validation

- [ ] Relu par Adrien ; décisions sur E1 à E5 reportées dans `docs/questions/` ou en tâches.
