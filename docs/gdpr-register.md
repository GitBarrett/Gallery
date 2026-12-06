# Registre des traitements (RGPD, art. 30) — Legendary Shots

_Document interne, non publié. Mis à jour le 06/12/2026. Source : `docs/legal/privacy.md` (fait foi pour les
utilisateurs) ; toute modification de l'une se reporte dans l'autre._

## Responsable du traitement

- Adrien Leygues (« Bootleygues »), particulier, éditeur non professionnel.
- Contact vie privée et point de contact DSA : aleygues@yahoo.fr.
- Pas de DPO (non obligatoire : pas de suivi à grande échelle ni de données sensibles).

## Traitements

Personnes concernées : membres (comptes), visiteurs (mesure d'usage, sécurité), personnes en liste d'attente,
invités. Aucune donnée sensible (art. 9) n'est collectée ; les métadonnées EXIF (localisation possible) sont
supprimées à l'envoi.

| # | Finalité | Données | Base légale | Durée | Destinataires / sous-traitants | Hors UE |
|---|---|---|---|---|---|---|
| 1 | Créer et sécuriser le compte | email, pseudo, empreinte du mot de passe (Argon2id), ID Google / Battle.net, acceptation des CGU | Contrat | Vie du compte + 30 jours | Cloudflare, Neon, Resend, Google / Blizzard (si connexion avec eux) | Oui (Cloudflare, Resend) |
| 2 | Faire fonctionner la galerie | captures, titres, légendes, tags, commentaires, j'aime, liens sociaux | Contrat | Jusqu'à suppression ou celle du compte | Cloudflare (R2, Images), Neon | Oui (Cloudflare) |
| 3 | Modération et obligations DSA | scores de modération, décisions, signalements, sanctions | Intérêt légitime ; obligation légale (DSA) | 1 an après la décision (plus si litige) ; pseudonymisé à la suppression du compte | Sightengine, Neon | Non |
| 4 | Empêcher la réinscription d'un compte banni | empreinte HMAC de l'email et des ID de connexion | Intérêt légitime | 1 an | Neon | Non |
| 5 | Journal des actions du staff | auteur, action, cible, date | Intérêt légitime | 2 ans | Neon | Non |
| 6 | Sécurité du staff | secret TOTP chiffré, codes de secours hachés | Intérêt légitime | Durée du rôle | Neon | Non |
| 7 | Lutte contre les abus | IP hachée (clé tournée chaque mois), journaux de sécurité, compteurs de limite | Intérêt légitime | 30 jours ; compteurs ≤ 24 h | Cloudflare, Neon | Oui (Cloudflare) |
| 8 | Compter les téléchargements | capture téléchargée, par jour | Intérêt légitime | 30 jours | Neon | Non |
| 9 | Emails transactionnels | email, contenu du message | Contrat | Le temps de l'envoi (journaux du fournisseur) | Resend | Oui (société américaine) |
| 10 | Emails d'annonces | email, date du consentement | Consentement | Jusqu'au retrait ou à la suppression du compte | Resend | Oui |
| 11 | Liste d'attente et invitations (bêta) | email ; empreinte de l'email invité | Consentement ; intérêt légitime | 3 mois après l'ouverture ; 30 jours après usage ou expiration | Neon, Resend | Oui (Resend) |
| 12 | Rapports de bug | texte, capture d'écran facultative, page, navigateur, ID du compte | Intérêt légitime | 12 mois | Neon, GitHub (sans email ni nom) | Oui (GitHub) |
| 13 | Suivi des erreurs | traces techniques, sans donnée personnelle | Intérêt légitime | Selon Sentry | Sentry (région UE) | Non |
| 14 | Mesure d'usage | identifiant aléatoire du navigateur, pages vues | Consentement | 12 mois | PostHog (UE) | Non |
| 15 | Publicité personnalisée (v1.x, T-67) | identifiants publicitaires | Consentement | Voir la politique cookies | Régie à choisir | À déterminer |
| 16 | Préférences | préférences de notification, choix cookies | Contrat ; obligation légale | Vie du compte ; 6 mois pour les cookies | Neon | Non |

Transferts hors UE : EU–US Data Privacy Framework ou clauses contractuelles types de la Commission, selon le
prestataire (voir ci-dessous).

## Sécurité (art. 32)

HTTPS et HSTS, TLS ≥ 1.2, mots de passe Argon2id, sessions en cookie scellé, TOTP pour le staff, secrets chiffrés,
originaux d'images jamais publics, accès aux données limité par service, sauvegardes Neon. Détail :
`docs/08-securite.md`.

## Accords de sous-traitance (DPA)

État au 06/12/2026, à confirmer sur chaque site (les liens et les modalités peuvent changer). « Automatique » : le
DPA fait partie des conditions acceptées à la création du compte, rien à signer.

| Prestataire | Rôle | DPA | Action d'Adrien |
|---|---|---|---|
| Cloudflare | Hébergement, R2, Images, Queues, sécurité | https://www.cloudflare.com/cloudflare-customer-dpa/ | Automatique : vérifier, rien à signer |
| Neon | Base de données (Francfort) | https://neon.tech/dpa | Automatique d'après ses conditions : vérifier |
| Resend | Emails | https://resend.com/legal/dpa | Automatique d'après ses conditions : vérifier |
| Sightengine | Modération des images | À demander au support si absent du compte | Vérifier ; le demander par email au besoin |
| PostHog | Mesure d'usage (UE) | https://posthog.com/dpa | Générer et signer le DPA depuis cette page |
| Sentry | Suivi des erreurs (UE) | https://sentry.io/legal/dpa/ | Automatique : vérifier |
| GitHub | Suivi des rapports de bug | https://github.com/customer-terms | Automatique (conditions GitHub) : vérifier |

Google et Blizzard (connexion OAuth) sont des responsables de traitement distincts : pas de DPA. La régie
publicitaire (T-67) aura le sien.

## Droits des personnes

Accès, rectification, effacement, limitation, opposition, portabilité, retrait du consentement : par email à
aleygues@yahoo.fr, réponse sous un mois. Suppression du compte en libre-service (effective à 30 jours, annulable) ;
export manuel jusqu'à T-65. Violation de données : notification à la CNIL sous 72 h si risque, procédure dans
`docs/runbooks/incident.md`.
