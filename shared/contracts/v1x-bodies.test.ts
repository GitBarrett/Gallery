import { describe, expect, it } from 'vitest'
import { DECISIONS } from '../domain/moderation'
import { AdminInviteBody, AdminUsersQuery, SetRoleBody, UpdateSettingBody } from './admin'
import { AddCollectionPhotoBody, CreateCollectionBody, UpdateCollectionBody } from './social'
import { CreateDonationBody, DonationWebhookBody } from './donations'
import { CancelContestBody, CreateContestBody, UpdateContestBody } from './contests'
import { AddSecretStepBody, CreateSecretQuestBody, SecretAttemptBody, SetSecretQuestStatusBody } from './secrets'
import {
  BanBody,
  CreateAppealBody,
  DecisionBody,
  LiftBody,
  RemoveLinkBody,
  ResolveAppealBody,
  SanctionBody,
  UndoBody,
} from './moderation'

// Request bodies of the v1.x routes: every one is validated before the use case (08-securite.md, Zod stricte).
const UUID = '0190c6a2-7c1e-7d4a-9b3e-2f5a1c8d9e01'
const reason = 'Insults in the comments.'
const contestBody = {
  slug: 'winter-veil',
  titleEn: 'Winter Veil',
  titleFr: 'Voile d’hiver',
  descriptionEn: 'Snowy scenes across Azeroth.',
  descriptionFr: 'Scènes enneigées en Azeroth.',
  theme: 'Winter',
  startsAt: '2026-12-01T00:00:00.000Z',
  endsAt: '2026-12-15T00:00:00.000Z',
}

describe('v1.x request bodies (contracts)', () => {
  it('US-40.2 accepts a contest and refuses a slug outside a-z, 0-9 and dashes', () => {
    expect(CreateContestBody.safeParse(contestBody).success).toBe(true)
    expect(CreateContestBody.safeParse({ ...contestBody, slug: 'Winter Veil' }).success).toBe(false)
    expect(CreateContestBody.safeParse({ ...contestBody, startsAt: 'tomorrow' }).success).toBe(false)
    expect(CreateContestBody.safeParse({ ...contestBody, extra: true }).success).toBe(false)
  })

  it('US-40.3 accepts a partial update, and refuses an unknown field or a luminance above 1', () => {
    expect(UpdateContestBody.safeParse({ titleEn: 'Frost' }).success).toBe(true)
    expect(UpdateContestBody.safeParse({}).success).toBe(true)
    expect(UpdateContestBody.safeParse({ owner: 'admin' }).success).toBe(false)
    expect(UpdateContestBody.safeParse({ bannerLuminance: 1.5 }).success).toBe(false)
  })

  it('US-46.1 needs a cancellation reason of 5 to 500 characters', () => {
    expect(CancelContestBody.safeParse({ reason: 'Rules bug' }).success).toBe(true)
    expect(CancelContestBody.safeParse({ reason: 'no' }).success).toBe(false)
  })

  it('US-76.1 & US-77.1 accepts a donation between the minimum and the maximum only', () => {
    expect(CreateDonationBody.parse({ amountCents: 500 })).toEqual({ amountCents: 500, badgeOptIn: false })
    expect(CreateDonationBody.safeParse({ amountCents: 199 }).success).toBe(false)
    expect(CreateDonationBody.safeParse({ amountCents: 100_001 }).success).toBe(false)
    expect(CreateDonationBody.safeParse({ amountCents: 500, email: 'not-an-email' }).success).toBe(false)
  })

  it('US-76.4 accepts a known provider status only', () => {
    expect(DonationWebhookBody.safeParse({ providerRef: 'don_1', status: 'succeeded' }).success).toBe(true)
    expect(DonationWebhookBody.safeParse({ providerRef: 'don_1', status: 'pending' }).success).toBe(false)
    expect(DonationWebhookBody.safeParse({ providerRef: '', status: 'failed' }).success).toBe(false)
  })

  it('US-81.3 bounds the answer of a secret attempt, and the step order', () => {
    expect(SecretAttemptBody.safeParse({ answer: 'first' }).success).toBe(true)
    expect(SecretAttemptBody.safeParse({ answer: '' }).success).toBe(false)
    expect(
      AddSecretStepBody.safeParse({
        stepOrder: 1,
        answer: 'first',
        clueEn: 'Clue one',
        clueFr: 'Indice un',
      }).success,
    ).toBe(true)
    expect(
      AddSecretStepBody.safeParse({ stepOrder: 0, answer: 'first', clueEn: 'Clue one', clueFr: 'Indice un' }).success,
    ).toBe(false)
    expect(SetSecretQuestStatusBody.safeParse({ status: 'draft' }).success).toBe(false)
    expect(SetSecretQuestStatusBody.safeParse({ status: 'active' }).success).toBe(true)
  })

  it('US-81.6 gives a secret quest a slug, two titles and an optional badge key', () => {
    const quest = { slug: 'the-lost-shot', titleEn: 'The Lost Shot', titleFr: 'La Capture Perdue' }
    expect(CreateSecretQuestBody.parse(quest).badgeKey).toBe('secret_keeper')
    expect(CreateSecretQuestBody.safeParse({ ...quest, slug: 'The Lost' }).success).toBe(false)
  })

  it('US-52.1 accepts a decision on an existing target, and refuses an unknown decision for its kind', () => {
    const photoDecision = DECISIONS.photo[0]!
    expect(
      DecisionBody.safeParse({ targetType: 'photo', targetId: UUID, decision: photoDecision, reason, rule: 'other' })
        .success,
    ).toBe(true)
    expect(
      DecisionBody.safeParse({
        targetType: 'photo',
        targetId: 'not-a-uuid',
        decision: photoDecision,
        reason,
        rule: 'other',
      }).success,
    ).toBe(false)
    expect(
      DecisionBody.safeParse({ targetType: 'photo', targetId: UUID, decision: 'made-up', reason, rule: 'other' })
        .success,
    ).toBe(false)
  })

  it('US-52.6, US-82.6 & US-53.1 accept the moderation actions with their reason and rule', () => {
    expect(UndoBody.safeParse({ photoId: UUID, reason, rule: 'other' }).success).toBe(true)
    expect(RemoveLinkBody.safeParse({ userId: UUID, platform: 'twitch', reason, rule: 'hate' }).success).toBe(true)
    expect(RemoveLinkBody.safeParse({ userId: UUID, platform: 'myspace', reason, rule: 'hate' }).success).toBe(false)
    expect(SanctionBody.safeParse({ type: 'warning', userId: UUID, reason, rule: 'hate' }).success).toBe(true)
    expect(SanctionBody.safeParse({ type: 'suspension', userId: UUID, days: 0, reason, rule: 'hate' }).success).toBe(
      false,
    )
    expect(SanctionBody.safeParse({ type: 'suspension', userId: UUID, days: 7, reason, rule: 'hate' }).success).toBe(
      true,
    )
    expect(LiftBody.safeParse({ userId: UUID, reason: 'Talked it through.' }).success).toBe(true)
    expect(BanBody.safeParse({ userId: UUID, reason, rule: 'hate' }).success).toBe(true)
  })

  it('US-52.5 needs a 20 to 2000 character appeal, and a reasoned resolution', () => {
    expect(CreateAppealBody.safeParse({ decisionId: UUID, message: 'Please review my capture again.' }).success).toBe(
      true,
    )
    expect(CreateAppealBody.safeParse({ decisionId: UUID, message: 'too short' }).success).toBe(false)
    expect(ResolveAppealBody.safeParse({ outcome: 'upheld', reason: 'Decision stands.' }).success).toBe(true)
    expect(ResolveAppealBody.safeParse({ outcome: 'dropped', reason: 'Decision stands.' }).success).toBe(false)
  })
})

describe('v1.x admin and collection bodies (contracts)', () => {
  it('US-55.1 accepts a known role only, and an admin setting with a key', () => {
    expect(SetRoleBody.safeParse({ role: 'moderator' }).success).toBe(true)
    expect(SetRoleBody.safeParse({ role: 'owner' }).success).toBe(false)
    expect(UpdateSettingBody.safeParse({ key: 'moderation.reportsToHide', value: 3 }).success).toBe(true)
    expect(UpdateSettingBody.safeParse({ key: '', value: 3 }).success).toBe(false)
    expect(AdminUsersQuery.safeParse({ q: '   ' }).success).toBe(false)
    expect(AdminUsersQuery.parse({ q: ' Ash ' })).toEqual({ q: 'Ash' })
  })

  it('US-56.5 invites an email in English by default, and refuses a malformed one', () => {
    expect(AdminInviteBody.parse({ email: 'ash@example.com' })).toEqual({ email: 'ash@example.com', locale: 'en' })
    expect(AdminInviteBody.safeParse({ email: 'nope' }).success).toBe(false)
    expect(AdminInviteBody.safeParse({ email: 'ash@example.com', locale: 'de' }).success).toBe(false)
  })

  it('US-34.1 names a collection of 1 to 80 characters and a description of up to 500', () => {
    expect(CreateCollectionBody.parse({ name: 'Sunsets' })).toEqual({ name: 'Sunsets', isPublic: false })
    expect(CreateCollectionBody.safeParse({ name: '' }).success).toBe(false)
    expect(CreateCollectionBody.safeParse({ name: 'x'.repeat(81) }).success).toBe(false)
    expect(UpdateCollectionBody.safeParse({ description: null }).success).toBe(true)
    expect(UpdateCollectionBody.safeParse({ description: 'x'.repeat(501) }).success).toBe(false)
    expect(AddCollectionPhotoBody.safeParse({ photoId: UUID }).success).toBe(true)
    expect(AddCollectionPhotoBody.safeParse({ photoId: 'p-1' }).success).toBe(false)
  })
})
