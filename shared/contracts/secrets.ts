import { z } from './zod'

/** GET /api/secrets/active (US-81.1, v1.x, T-74a): the active quest for the footer star and the terminal, or null. */
export const ActiveSecretQuestResponse = z.strictObject({
  quest: z
    .strictObject({
      slug: z.string(),
      titleEn: z.string(),
      titleFr: z.string(),
      introEn: z.string().nullable(),
      introFr: z.string().nullable(),
      objectNameEn: z.string().nullable(),
      objectNameFr: z.string().nullable(),
    })
    .nullable(),
})
export type ActiveSecretQuestResponse = z.infer<typeof ActiveSecretQuestResponse>

/** GET /api/secrets/landmark (US-81.11, T-74b): the place name of the 404 treasure map, null until the admin sets it. */
export const SecretLandmarkResponse = z.strictObject({ name: z.string().nullable() })
export type SecretLandmarkResponse = z.infer<typeof SecretLandmarkResponse>

/** POST /api/secrets/{slug}/attempt (US-81.1, US-81.2, US-81.5, v1.x, T-73). */
export const SecretAttemptBody = z.strictObject({
  answer: z.string().trim().min(1).max(200),
  context: z.string().trim().max(200).optional(),
})
export type SecretAttemptBody = z.infer<typeof SecretAttemptBody>

export const SecretAttemptResponse = z.discriminatedUnion('ok', [
  z.strictObject({
    ok: z.literal(false),
  }),
  z.strictObject({
    ok: z.literal(true),
    clueEn: z.string(),
    clueFr: z.string(),
    signInToKeepProgress: z.boolean(),
    completed: z.boolean(),
  }),
])
export type SecretAttemptResponse = z.infer<typeof SecretAttemptResponse>

export const HallOfSeekersResponse = z.strictObject({
  titleEn: z.string(),
  titleFr: z.string(),
  seekers: z.array(
    z.strictObject({
      username: z.string(),
      completedAt: z.iso.datetime(),
    }),
  ),
})
export type HallOfSeekersResponse = z.infer<typeof HallOfSeekersResponse>

/** POST /api/admin/secrets (US-81.6, v1.x, T-74). */
export const CreateSecretQuestBody = z.strictObject({
  slug: z
    .string()
    .trim()
    .min(3)
    .max(64)
    .regex(/^[a-z0-9-]+$/),
  titleEn: z.string().trim().min(2).max(120),
  titleFr: z.string().trim().min(2).max(120),
  badgeKey: z.string().trim().min(2).max(64).default('secret_keeper'),
  startsAt: z.iso.datetime().nullable().optional(),
  endsAt: z.iso.datetime().nullable().optional(),
})
export type CreateSecretQuestBody = z.infer<typeof CreateSecretQuestBody>

/** POST /api/admin/secrets/{id}/steps (US-81.6, v1.x, T-74): answer hashed once to HMAC, never returned. */
export const AddSecretStepBody = z.strictObject({
  stepOrder: z.int().min(1).max(50),
  triggerType: z.string().trim().min(1).max(40).default('text'),
  requiredContext: z.string().trim().max(200).nullable().optional(),
  answer: z.string().trim().min(1).max(200),
  clueEn: z.string().trim().min(2).max(1000),
  clueFr: z.string().trim().min(2).max(1000),
})
export type AddSecretStepBody = z.infer<typeof AddSecretStepBody>

export const SetSecretQuestStatusBody = z.strictObject({
  status: z.enum(['active', 'closed']),
})
export type SetSecretQuestStatusBody = z.infer<typeof SetSecretQuestStatusBody>

/** POST /api/admin/secrets/{id}/texts (US-81.6, T-74e): intro and loot names; an empty text is stored as null. */
export const SetSecretQuestTextsBody = z.strictObject({
  introEn: z.string().trim().max(1000).nullable(),
  introFr: z.string().trim().max(1000).nullable(),
  objectNameEn: z.string().trim().max(60).nullable(),
  objectNameFr: z.string().trim().max(60).nullable(),
})
export type SetSecretQuestTextsBody = z.infer<typeof SetSecretQuestTextsBody>

export const AdminSecretQuestView = z.strictObject({
  id: z.uuid(),
  slug: z.string(),
  titleEn: z.string(),
  titleFr: z.string(),
  badgeKey: z.string(),
  status: z.enum(['draft', 'active', 'closed']),
  stepsCount: z.int().min(0),
  introEn: z.string().nullable(),
  introFr: z.string().nullable(),
  objectNameEn: z.string().nullable(),
  objectNameFr: z.string().nullable(),
})
export type AdminSecretQuestView = z.infer<typeof AdminSecretQuestView>
