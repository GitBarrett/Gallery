import { REPORT_REASONS } from './reports'

/** What a moderator may decide on each kind of target (US-52.2); `dismissed` closes the reports of a profile. */
export const DECISIONS = {
  photo: ['published', 'hidden', 'rejected'],
  comment: ['published', 'hidden'],
  profile: ['dismissed'],
} as const
export type Decision = (typeof DECISIONS)[keyof typeof DECISIONS][number]

/** Rule of the Terms a decision applies (Digital Services Act statement of reasons): the reasons of a report. */
export const MODERATION_RULES = REPORT_REASONS
export type ModerationRule = (typeof MODERATION_RULES)[number]

/** Bounds of the reason written by the moderator, sent to the author with the decision. */
export const DECISION_REASON = { min: 10, max: 500 } as const

/** Sanctions a moderator gives (US-53.1); the ban is an admin's, after a reauthentication (T-52b). */
export const SANCTIONS = ['warning', 'suspension'] as const
export type Sanction = (typeof SANCTIONS)[number]
export const SUSPENSION_DAYS = { min: 1, max: 90 } as const
