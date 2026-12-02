# Q110 — Bandeau cookies en bas de page

- **Statut** : Tranché — Adrien, 02/12/2026 (« déplacer la gestion des cookies en bas de page »)
- **Contexte** : Q39 avait placé le bandeau de consentement en haut de page, dans le flux : il repoussait l'en-tête
  et le contenu à chaque première visite.
- **Décision** : le bandeau colle au bas de l'écran (`position: sticky`), au-dessus de la barre d'onglets sur mobile,
  et vient se ranger sous le pied de page en fin de page : il ne masque rien définitivement. Il est placé en dernier
  dans la page (après le pied de page) ; contenu, boutons et panneau « Customise » inchangés. Remplace la position
  décidée en Q39 ; le reste de Q39 reste en vigueur.
