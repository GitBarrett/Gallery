# Q111 — Liste d'attente : point de départ des 3 mois de conservation

- **Statut** : Tranchée par Adrien le 03/12/2026 : **autre option**, date du premier passage de
  `features.inviteOnly` à `false` enregistrée automatiquement, liste purgée 3 mois après ; appliquée en T-57l
  (`waitlist.openedAt` ; seules les inscriptions antérieures à cette date sont purgées : celles d'un retour au mode
  invitation, pour un incident, ne disparaissent pas le lendemain).
- **Contexte** : `03-architecture.md` (crons) et `privacy.md` gardent les emails de la liste d'attente « jusqu'à 3 mois
  après l'ouverture publique ». Le code ne connaît pas de date d'ouverture : `features.inviteOnly` peut être coupé puis
  remis. Rien ne dit non plus si les inscrits reçoivent un email à l'ouverture (aujourd'hui : seulement s'ils sont promus
  depuis `/admin/invites`).
- **Option proposée** (la plus simple et réversible) : un réglage `waitlist.openedAt` (date), posé par l'admin au
  moment de l'ouverture ; le cron quotidien supprime toute la liste 3 mois après cette date. Tant qu'il est vide, rien
  n'est supprimé (la bêta n'est pas ouverte : les inscrits attendent leur invitation).
- **Autre option** : la date du premier passage de `features.inviteOnly` à `false`, enregistrée automatiquement ; plus
  fragile si le mode est remis pour un incident.
- **En attendant** : T-57a ne purge pas la liste d'attente.
