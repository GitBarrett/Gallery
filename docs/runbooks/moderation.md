# Runbook — Moderation: illegal content, authorities, appeals

08-securite.md § 4 and § 7, 02-specs-fonctionnelles.md (moderation). Day-to-day decisions go through
`/admin/moderation` (queue, reports, sanctions); this runbook covers what the queue alone does not.

## Child sexual abuse material (CSAM)

Any capture, avatar or comment reported or suspected as such:

1. **Remove it at once** from the queue (*Remove*): it leaves the site and the edge cache; the original moves to
   `trash/` of `ls-prod`. Ban the account (*Ban*, rule `nudity`, reason « Illegal content »): its email and OAuth identities are fingerprinted
   for a year (US-53.5).
2. **Never download, open again, copy to a computer or share it**, not even to colleagues: possessing it is an offence.
3. **Preserve it for the authorities** without touching it: copy the object inside R2, out of the 30-day trash, by
   `pnpm exec wrangler r2 object get ls-prod/trash/originals/<photoId> --pipe --remote |
   pnpm exec wrangler r2 object put ls-prod/legal-hold/<photoId> --pipe --remote` (no lifecycle rule on
   `legal-hold/`). Note the capture id, the account id and username, the dates (upload, report, removal) and the
   audit log entries.
4. **Report it on PHAROS** (https://www.internet-signalement.gouv.fr): the facts and the identifiers of step 3, no
   file. Keep the acknowledgement number with the note.
5. Delete the `legal-hold/` copy only when the authorities say so, or once they confirm they no longer need it.

## Terrorist content

A **removal order** from an authority (EU regulation 2021/784, TCO) must be executed **within one hour**: remove the
content from the queue, preserve it as above (`legal-hold/`), answer the authority with the time of removal. Spontaneous
reports of such content: same as CSAM steps 1 to 4 (PHAROS).

## Other illegal content and legal requests

- **Notice under the DSA** (hate, harassment, copyright, personal information…): the report form already records
  it; decide in the queue, the author is told the reason and the rule (US-52). A notice by email or letter: create the
  report yourself from the content's page, then decide.
- **Request from the police or a court** (identity of an author): answer only a written request from an authority,
  with what we hold (email, sign-up date, hashed IPs are not reversible). Keep a copy of the request and of the answer.
- **Copyright holder**: remove the capture if the claim is plausible; the author may answer by email (appeal).

## Appeals by email (MVP, until T-71)

Members contest a decision by writing to the contact address in the Terms.

1. Acknowledge within 7 days; answer within one month.
2. The decision is reviewed by **another** moderator than its author (`/admin/audit` shows who decided).
3. Overturned: *Undo* in the queue (capture published again, T-51a), lift the sanction (*Lift*), or put a removed
   social link back by hand; the member is notified by the app. Upheld: answer with the rule and the reason.
4. Note the outcome in the audit (the actions above are journaled) and keep the emails one year, like the decisions.

## Overwhelmed queue

More reports than the team can handle: raise the automatic thresholds in `/admin/settings` (stricter Sightengine
scores send more captures to review, looser fewer), turn `features.inviteOnly` on to slow sign-ups, and if needed
maintenance mode (incident.md).
