# Q115 — LCP mobile de la page photo : bloquant depuis les runners américains ou non

- **Statut** : Tranchée par Adrien le 03/12/2026 : option 1 (avertissement sur la page photo, LCP réel des visiteurs
  suivi après l'ouverture).
- **Contexte** : T-57k (PR #181, 03/12/2026). Après les styles intégrés à la page et l'image d'en-tête mobile allégée,
  le LCP mobile (US-68.1, < 2,5 s, 4G simulée) mesuré dans la CI vaut : accueil 2,29 s, page de version 1,00 s,
  page photo 2,73 s. Sur la page photo, l'image (2,7 Ko sur la preview) ne pèse rien : la première réponse du
  document fait l'essentiel (le Worker y passe ≈ 50 à 90 ms par appel d'API ; le reste est l'aller-retour des runners
  américains vers Francfort et le passage par Cloudflare Access). La même mesure lancée depuis la France sur la même
  preview donne 2,0 s.
- **Appliqué** (le plus simple et réversible) : LCP bloquant sur l'accueil et la page de version ; sur la page photo,
  affiché en avertissement, sans bloquer.
- **Options** :
  1. Garder l'avertissement sur la page photo et suivre le LCP réel des visiteurs (Cloudflare Web Analytics, Core
     Web Vitals) après l'ouverture.
  2. Rendre aussi la page photo bloquante, au prix d'échecs de CI dus à la distance et non au site.
  3. Mesurer depuis l'Europe (runner auto-hébergé ou service payant).
- **Proposé** : option 1.
