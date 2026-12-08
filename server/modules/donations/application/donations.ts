import { err, ok, type Result } from '../../../../shared/domain/result'
import type { Clock } from '../../../platform/clock'
import type { IdGenerator } from '../../../platform/ids'
import { isValidDonationAmount, verifyDonationWebhook } from '../domain/donations'
import type { DonationMailer, DonationProvider, DonationsRepository, DonationStatus, StoredDonation } from './ports'

export type DonationError =
  { kind: 'not_found' } | { kind: 'invalid'; field: string; reason: string } | { kind: 'forbidden'; reason: string }

export const createDonationCheckout =
  (deps: { repo: DonationsRepository; provider: DonationProvider; ids: IdGenerator; siteUrl: string }) =>
  async (cmd: {
    userId: string | null
    amountCents: number
    badgeOptIn: boolean
    email?: string
  }): Promise<Result<{ id: string; providerRef: string; checkoutUrl: string }, DonationError>> => {
    if (!isValidDonationAmount(cmd.amountCents)) {
      return err({ kind: 'invalid', field: 'amountCents', reason: 'below_minimum' })
    }
    const providerRef = `don_${deps.ids.next()}`
    const created = await deps.repo.createPending({
      providerRef,
      userId: cmd.userId,
      donorEmail: cmd.email ?? null,
      amountCents: cmd.amountCents,
      currency: 'EUR',
      badgeOptIn: cmd.badgeOptIn,
    })
    const { checkoutUrl } = await deps.provider.createCheckout({
      amountCents: cmd.amountCents,
      currency: 'EUR',
      providerRef,
      siteUrl: deps.siteUrl,
    })
    return ok({ id: created.id, providerRef: created.providerRef, checkoutUrl })
  }

/** US-76.4, US-77.1, US-77.3: idempotent webhook handling + Supporter badge + non-deductible receipt email. */
export const handleDonationWebhook =
  (deps: { repo: DonationsRepository; mailer: DonationMailer; clock: Clock; webhookSecret: string }) =>
  async (cmd: {
    rawBody: string
    signature: string
    providerRef: string
    status: Exclude<DonationStatus, 'pending'>
    donorEmail?: string | null
  }): Promise<Result<{ applied: boolean }, DonationError>> => {
    if (!verifyDonationWebhook(cmd.rawBody, cmd.signature, deps.webhookSecret)) {
      return err({ kind: 'forbidden', reason: 'invalid_signature' })
    }
    const updated = await deps.repo.finalize(cmd.providerRef, cmd.status, cmd.donorEmail ?? null, deps.clock.now())
    if (!updated) return ok({ applied: false }) // already finalized: idempotent

    if (updated.status === 'succeeded') {
      if (updated.badgeOptIn && updated.userId) {
        await deps.repo.awardSupporterBadge(updated.userId)
      }
      const to = updated.donorEmail ?? cmd.donorEmail
      if (to) {
        const eur = (updated.amountCents / 100).toFixed(2)
        await deps.mailer.send({
          to,
          subject: 'Merci pour votre soutien — Legendary Shots',
          text: `Reçu de don : ${eur} ${updated.currency} (${updated.providerRef}). Mention légale : don à un service en ligne, non déductible.`,
        })
      }
    }
    return ok({ applied: true })
  }

export const getDonationStatus =
  (deps: { repo: DonationsRepository }) =>
  async (query: {
    providerRef: string
  }): Promise<Result<{ status: DonationStatus; amountCents: number; currency: string }, DonationError>> => {
    const found = await deps.repo.findByProviderRef(query.providerRef)
    if (!found) return err({ kind: 'not_found' })
    return ok({ status: found.status, amountCents: found.amountCents, currency: found.currency })
  }

export const listMyDonations =
  (deps: { repo: DonationsRepository }) =>
  async (query: { userId: string }): Promise<StoredDonation[]> =>
    deps.repo.listByUser(query.userId)
