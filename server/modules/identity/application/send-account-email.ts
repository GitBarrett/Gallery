import type { Clock } from '../../../platform/clock'
import type { IdGenerator } from '../../../platform/ids'
import { DELETION_GRACE_MS, hashToken, newToken, RESET_TTL_MS, VERIFY_TTL_MS } from './email-tokens'
import type { IdentityRepository, Locale, Mailer, OAuthProviderName } from './ports'

export type AccountEmail = {
  template:
    | 'verify'
    | 'reset'
    | 'password_changed'
    | 'account_exists'
    | 'signin_locked'
    | 'mfa_locked'
    | 'account_banned'
    | 'email_change'
    | 'email_change_alert'
    | 'deletion_cancel'
    | 'oauth_linked'
    | 'oauth_unlinked'
  userId: string
  /** `oauth_linked` and `oauth_unlinked` only: the provider (ASVS E4). */
  provider?: OAuthProviderName
  /** `email_change` only: the address to confirm, which receives the link (US-07.2). */
  newEmail?: string
  /** `mfa_locked` only: the staff member whose TOTP is blocked, told to the admins (08-securite.md § 8). */
  lockedUsername?: string
  /** `account_banned` only: the reason of the ban (US-53.1). */
  reason?: string
}

// Templates that carry a single-use link: token type, validity and page that reads it from the fragment
const LINKS = {
  verify: { type: 'verify', ttlMs: VERIFY_TTL_MS, page: '/verify-email' },
  reset: { type: 'reset', ttlMs: RESET_TTL_MS, page: '/reset' },
  email_change: { type: 'email_change', ttlMs: VERIFY_TTL_MS, page: '/confirm-email' },
  deletion_cancel: { type: 'deletion_cancel', ttlMs: DELETION_GRACE_MS, page: '/cancel-deletion' },
} as const

/** The page an email without a single-use link points to; the sign-in for the others. */
const PAGES: Partial<Record<AccountEmail['template'], string>> = {
  password_changed: '/reset',
  mfa_locked: '/admin',
  account_banned: '/terms',
  oauth_linked: '/settings',
  oauth_unlinked: '/settings',
}

const PROVIDER_NAMES: Record<OAuthProviderName, string> = { google: 'Google', battlenet: 'Battle.net' }

type Texts = { subject: string; text: (username: string, link: string, detail?: string) => string }

// Bilingual templates (03-architecture.md § Emails transactionnels): plain text, no user HTML
const TEMPLATES: Record<Locale, Record<AccountEmail['template'], Texts>> = {
  en: {
    verify: {
      subject: 'Verify your email',
      text: (name, link) =>
        `Hello ${name},\n\nConfirm your email address to publish your captures on Legendary Shots:\n${link}\n\n` +
        `This link is valid for 24 hours. If you did not create this account, ignore this email.`,
    },
    reset: {
      subject: 'Reset your password',
      text: (name, link) =>
        `Hello ${name},\n\nChoose a new password for your Legendary Shots account:\n${link}\n\n` +
        `This link is valid for 1 hour and signs you out everywhere. If you did not ask for it, ignore this email: ` +
        `your password stays the same.`,
    },
    account_exists: {
      subject: 'You already have an account',
      text: (name, link) =>
        `Hello ${name},\n\nSomeone tried to create a Legendary Shots account with this email address, ` +
        `but you already have one. Sign in here, or reset your password from that page:\n${link}\n\n` +
        `If it was not you, you can ignore this email.`,
    },
    password_changed: {
      subject: 'Your password was changed',
      text: (name, link) =>
        `Hello ${name},\n\nThe password of your Legendary Shots account was just changed with a reset link, ` +
        `and every device was signed out.\n\nIf it was you, there is nothing to do. If it was not, someone can ` +
        `read your emails: secure your mailbox, then reset your password again:\n${link}`,
    },
    signin_locked: {
      subject: 'Sign-in to your account is paused',
      text: (name, link) =>
        `Hello ${name},\n\nThere were 20 sign-in attempts on your Legendary Shots account within an hour, the last one failed, ` +
        `so signing in with your password is paused for up to an hour.\n\nIf it was you, wait a little and try ` +
        `again. If it was not, your password is still safe; you can change it from the sign-in page:\n${link}`,
    },
    mfa_locked: {
      subject: 'A staff two-factor authentication is blocked',
      text: (name, link, staff) =>
        `Hello ${name},\n\nThe two-factor authentication of the staff account ${staff} is blocked for 15 minutes ` +
        `after 5 wrong codes.\n\nIf they did not do it, their account may be under attack. Staff administration:\n${link}`,
    },
    account_banned: {
      subject: 'Your Legendary Shots account is banned',
      text: (name, link, reason) =>
        `Hello ${name},

Your account was banned by the administration: you can no longer sign in, and your ` +
        `captures and comments are no longer shown. Reason: ${reason}

You can appeal by email within 6 months; ` +
        `the address is in the Terms:
${link}`,
    },
    email_change: {
      subject: 'Confirm your new email',
      text: (name, link) =>
        `Hello ${name},\n\nConfirm this address as the new email of your Legendary Shots account:\n${link}\n\n` +
        `This link is valid for 24 hours. Until then, your email stays the same. If you did not ask for it, ` +
        `ignore this email.`,
    },
    email_change_alert: {
      subject: 'A change of email was asked',
      text: (name, link) =>
        `Hello ${name},\n\nSomeone asked to change the email of your Legendary Shots account. It changes only ` +
        `once the new address is confirmed.\n\nIf it was you, there is nothing to do. If it was not, change your ` +
        `password now from the sign-in page:\n${link}`,
    },
    deletion_cancel: {
      subject: 'Your account will be deleted in 30 days',
      text: (name, link) =>
        `Hello ${name},\n\nYour Legendary Shots account and your captures will be deleted for good in 30 days. ` +
        `Until then, they are hidden and you are signed out.\n\nChanged your mind? Cancel the deletion here:\n` +
        `${link}\n\nIf you did not ask for it, cancel it, then change your password.`,
    },
    oauth_linked: {
      subject: 'A sign-in method was added to your account',
      text: (name, link, provider) =>
        `Hello ${name},\n\nA ${provider} account was just linked to your Legendary Shots account: it can now ` +
        `sign you in.\n\nIf it was you, there is nothing to do. If it was not, unlink it and change your password ` +
        `from your settings:\n${link}`,
    },
    oauth_unlinked: {
      subject: 'A sign-in method was removed from your account',
      text: (name, link, provider) =>
        `Hello ${name},\n\nThe ${provider} account linked to your Legendary Shots account was just unlinked: it ` +
        `no longer signs you in.\n\nIf it was you, there is nothing to do. If it was not, change your password ` +
        `from your settings:\n${link}`,
    },
  },
  fr: {
    verify: {
      subject: 'Vérifiez votre adresse email',
      text: (name, link) =>
        `Bonjour ${name},\n\nConfirmez votre adresse email pour publier vos captures sur Legendary Shots :\n` +
        `${link}\n\nCe lien est valable 24 heures. Si vous n'avez pas créé ce compte, ignorez cet email.`,
    },
    reset: {
      subject: 'Réinitialisez votre mot de passe',
      text: (name, link) =>
        `Bonjour ${name},\n\nChoisissez un nouveau mot de passe pour votre compte Legendary Shots :\n${link}\n\n` +
        `Ce lien est valable 1 heure et vous déconnecte partout. Si vous ne l'avez pas demandé, ignorez cet email : ` +
        `votre mot de passe reste inchangé.`,
    },
    account_exists: {
      subject: 'Vous avez déjà un compte',
      text: (name, link) =>
        `Bonjour ${name},\n\nQuelqu'un a essayé de créer un compte Legendary Shots avec cette adresse, ` +
        `mais vous en avez déjà un. Connectez-vous ici, ou réinitialisez votre mot de passe depuis cette page :\n` +
        `${link}\n\nSi ce n'était pas vous, ignorez cet email.`,
    },
    password_changed: {
      subject: 'Votre mot de passe a été modifié',
      text: (name, link) =>
        `Bonjour ${name},\n\nLe mot de passe de votre compte Legendary Shots vient d'être modifié avec un lien de ` +
        `réinitialisation, et tous vos appareils ont été déconnectés.\n\nSi c'était vous, il n'y a rien à faire. ` +
        `Sinon, quelqu'un peut lire vos emails : sécurisez votre boîte mail, puis réinitialisez de nouveau votre ` +
        `mot de passe :\n${link}`,
    },
    signin_locked: {
      subject: 'La connexion à votre compte est suspendue',
      text: (name, link) =>
        `Bonjour ${name},\n\n20 tentatives de connexion, la dernière en échec, ont eu lieu sur votre compte Legendary Shots en une heure : ` +
        `la connexion par mot de passe est suspendue pendant une heure au plus.\n\nSi c'était vous, patientez un ` +
        `peu avant de réessayer. Sinon, votre mot de passe reste protégé ; vous pouvez le changer depuis la page ` +
        `de connexion :\n${link}`,
    },
    mfa_locked: {
      subject: 'Une double authentification du staff est bloquée',
      text: (name, link, staff) =>
        `Bonjour ${name},\n\nLa double authentification du compte staff ${staff} est bloquée pour 15 minutes ` +
        `après 5 codes erronés.\n\nSi cette personne n'en est pas à l'origine, son compte est peut-être attaqué. ` +
        `Administration du staff :\n${link}`,
    },
    account_banned: {
      subject: 'Votre compte Legendary Shots est banni',
      text: (name, link, reason) =>
        `Bonjour ${name},

Votre compte a été banni par l'administration : vous ne pouvez plus vous connecter, ` +
        `et vos captures et commentaires ne sont plus affichés. Motif : ${reason}

Vous pouvez faire appel par ` +
        `email sous 6 mois ; l'adresse figure dans les Conditions :
${link}`,
    },
    email_change: {
      subject: 'Confirmez votre nouvelle adresse email',
      text: (name, link) =>
        `Bonjour ${name},\n\nConfirmez cette adresse comme nouvel email de votre compte Legendary Shots :\n` +
        `${link}\n\nCe lien est valable 24 heures. D'ici là, votre email reste inchangé. Si vous ne l'avez pas ` +
        `demandé, ignorez cet email.`,
    },
    email_change_alert: {
      subject: "Un changement d'email a été demandé",
      text: (name, link) =>
        `Bonjour ${name},\n\nQuelqu'un a demandé à changer l'email de votre compte Legendary Shots. Il ne ` +
        `change qu'une fois la nouvelle adresse confirmée.\n\nSi c'était vous, il n'y a rien à faire. Sinon, ` +
        `changez tout de suite votre mot de passe depuis la page de connexion :\n${link}`,
    },
    deletion_cancel: {
      subject: 'Votre compte sera supprimé dans 30 jours',
      text: (name, link) =>
        `Bonjour ${name},\n\nVotre compte Legendary Shots et vos captures seront supprimés définitivement dans ` +
        `30 jours. D'ici là, ils sont masqués et vous êtes déconnecté.\n\nVous avez changé d'avis ? Annulez la ` +
        `suppression ici :\n${link}\n\nSi vous ne l'avez pas demandée, annulez-la, puis changez votre mot de passe.`,
    },
    oauth_linked: {
      subject: 'Un moyen de connexion a été ajouté à votre compte',
      text: (name, link, provider) =>
        `Bonjour ${name},\n\nUn compte ${provider} vient d'être relié à votre compte Legendary Shots : il permet ` +
        `désormais de vous connecter.\n\nSi c'était vous, il n'y a rien à faire. Sinon, retirez-le et changez ` +
        `votre mot de passe depuis vos réglages :\n${link}`,
    },
    oauth_unlinked: {
      subject: 'Un moyen de connexion a été retiré de votre compte',
      text: (name, link, provider) =>
        `Bonjour ${name},\n\nLe compte ${provider} relié à votre compte Legendary Shots vient d'être retiré : il ` +
        `ne permet plus de vous connecter.\n\nSi c'était vous, il n'y a rien à faire. Sinon, changez votre mot de ` +
        `passe depuis vos réglages :\n${link}`,
    },
  },
}

/** The one detail a template shows: staff member, ban reason or provider. */
// Label of the link's button in the HTML version of each email (T-57s)
const BUTTONS: Record<Locale, Record<AccountEmail['template'], string>> = {
  en: {
    verify: 'Verify my email',
    reset: 'Choose a new password',
    account_exists: 'Sign in',
    password_changed: 'Reset my password',
    signin_locked: 'Go to sign-in',
    mfa_locked: 'Open the administration',
    account_banned: 'Read the Terms',
    email_change: 'Confirm this email',
    email_change_alert: 'Go to sign-in',
    deletion_cancel: 'Keep my account',
    oauth_linked: 'Open my settings',
    oauth_unlinked: 'Open my settings',
  },
  fr: {
    verify: 'Vérifier mon email',
    reset: 'Choisir un nouveau mot de passe',
    account_exists: 'Me connecter',
    password_changed: 'Réinitialiser mon mot de passe',
    signin_locked: 'Aller à la connexion',
    mfa_locked: "Ouvrir l'administration",
    account_banned: 'Lire les conditions',
    email_change: 'Confirmer cette adresse',
    email_change_alert: 'Aller à la connexion',
    deletion_cancel: 'Garder mon compte',
    oauth_linked: 'Ouvrir mes réglages',
    oauth_unlinked: 'Ouvrir mes réglages',
  },
}

const detailOf = ({ lockedUsername, reason, provider }: AccountEmail) =>
  lockedUsername ?? reason ?? (provider && PROVIDER_NAMES[provider])

/**
 * Consumer of the identity emails (queue `emails`). The token is created here, at sending time, so that it
 * never sits in clear in the outbox. Run once per event by the idempotency guard, in its transaction.
 */
export const sendAccountEmail =
  (deps: { repo: IdentityRepository; mailer: Mailer; clock: Clock; ids: IdGenerator; siteUrl: string }) =>
  async (email: AccountEmail): Promise<void> => {
    const { template, userId, newEmail } = email
    const recipient = await deps.repo.findRecipient(userId)
    const to = template === 'email_change' ? newEmail : recipient?.email
    if (!recipient || !to) return // account deleted in the meantime, or without email (Battle.net, Q55)
    const base = `${deps.siteUrl}${recipient.locale === 'fr' ? '/fr' : ''}`
    let link = `${base}${PAGES[template] ?? '/signin'}`
    if (template in LINKS) {
      const { type, ttlMs, page } = LINKS[template as keyof typeof LINKS]
      const token = newToken()
      await deps.repo.createEmailToken({
        id: deps.ids.next(),
        userId,
        type,
        tokenHash: await hashToken(token),
        expiresAt: new Date(deps.clock.now().getTime() + ttlMs),
        ...(type === 'email_change' && { newEmail: to }),
      })
      link = `${base}${page}#${token}` // fragment: the token never reaches a server log
    }
    const texts = TEMPLATES[recipient.locale][template]
    await deps.mailer.send({
      to,
      subject: texts.subject,
      text: texts.text(recipient.username, link, detailOf(email)),
      button: BUTTONS[recipient.locale][template],
      locale: recipient.locale,
    })
  }
