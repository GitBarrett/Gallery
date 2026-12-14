import { sql } from 'drizzle-orm'
import {
  type AnyPgColumn,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

// Conventions (03-architecture.md § Modèle de données): UUID v7 keys, timestamptz UTC dates, indexes on foreign
// keys. Statuses are constrained text rather than Postgres enums, simpler to evolve with
// expand → contract.
const id = () =>
  uuid('id')
    .primaryKey()
    .default(sql`uuidv7()`)
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow()
const at = (name: string) => timestamp(name, { withTimezone: true })

// Full-text search (ADR-007): `simple` configuration (no stemming, the proper nouns of both languages) on the text
// lower-cased without accents. `f_unaccent` is the immutable wrapper of unaccent made by migration 0020: a generated
// column may only call immutable functions.
const tsvector = customType<{ data: string }>({ dataType: () => 'tsvector' })
const words = (column: string, weight: 'A' | 'B' | 'C') =>
  `setweight(to_tsvector('simple', public.f_unaccent(lower(coalesce(${column}, '')))), '${weight}')`

/** Events written in the transaction of the business data, relayed to the Queues (10-clean-architecture.md § 4). */
export const outbox = pgTable(
  'outbox',
  {
    id: id(),
    topic: text('topic').notNull(),
    payload: jsonb('payload').notNull(),
    createdAt: createdAt(),
    publishedAt: at('published_at'),
  },
  (t) => [
    index('outbox_unpublished_idx')
      .on(t.createdAt)
      .where(sql`${t.publishedAt} is null`),
  ],
)

/** Queue consumer idempotency: a message already processed is ignored. */
export const processedMessages = pgTable(
  'processed_messages',
  {
    consumer: text('consumer').notNull(),
    messageId: text('message_id').notNull(),
    processedAt: at('processed_at').notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.consumer, t.messageId] })],
)

/** Accounts (identity module). Email and username are unique ignoring case; the username keeps its display case. */
export const users = pgTable(
  'users',
  {
    id: id(),
    email: text('email'), // null: OAuth account without email
    emailVerifiedAt: at('email_verified_at'),
    passwordHash: text('password_hash'), // PHC string (ADR-015); null: OAuth only
    username: text('username').notNull(),
    usernameChangedAt: at('username_changed_at'),
    avatarKey: text('avatar_key'),
    avatarPendingKey: text('avatar_pending_key'),
    bio: text('bio'),
    locale: text('locale').notNull().default('en'),
    role: text('role').notNull().default('user'),
    status: text('status').notNull().default('active'),
    deletionRequestedAt: at('deletion_requested_at'),
    // end of a suspension (US-53.2): the session reads the account active again from then, the hourly cron writes it
    suspendedUntil: at('suspended_until'),
    termsAcceptedAt: at('terms_accepted_at'),
    termsVersion: text('terms_version'),
    qualityIntroSentAt: at('quality_intro_sent_at'),
    notificationPrefs: jsonb('notification_prefs').notNull().default({}),
    announcementsAcceptedAt: at('announcements_accepted_at'), // consent to announcement emails, null: none (T-57r)
    faction: text('faction'), // alliance | horde, null until chosen (T-57p)
    // one of its own captures as the banner of the profile, shown while public (T-57z); gone with the capture
    coverPhotoId: uuid('cover_photo_id').references((): AnyPgColumn => photos.id, { onDelete: 'set null' }),
    mfaTotpSecretEnc: text('mfa_totp_secret_enc'), // AES-GCM, MFA_ENCRYPTION_KEY
    mfaEnabledAt: at('mfa_enabled_at'),
    mfaLastStep: integer('mfa_last_step'), // last accepted 30 s TOTP step: replay refused

    contestBanUntil: at('contest_ban_until'),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('users_email_unique').on(sql`lower(${t.email})`),
    uniqueIndex('users_username_unique').on(sql`lower(${t.username})`),
    check('users_locale_check', sql`${t.locale} in ('en', 'fr')`),
    check('users_faction_check', sql`${t.faction} in ('alliance', 'horde')`),
    check('users_role_check', sql`${t.role} in ('user', 'moderator', 'admin')`),
    check('users_status_check', sql`${t.status} in ('active', 'suspended', 'banned', 'pending_deletion')`),
  ],
)

/** Provider identities linked to an account (US-02): one account per (provider, subject). */
export const oauthAccounts = pgTable(
  'oauth_accounts',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    providerUserId: text('provider_user_id').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('oauth_accounts_subject_unique').on(t.provider, t.providerUserId),
    index('oauth_accounts_user_idx').on(t.userId),
    check('oauth_accounts_provider_check', sql`${t.provider} in ('google', 'battlenet')`),
  ],
)

/** Former usernames: /u/{old} redirects (301) to the account for 90 days, then the daily cron purges (US-05.4). */
export const usernameRedirects = pgTable(
  'username_redirects',
  {
    oldUsername: text('old_username').primaryKey(), // lowercase
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: at('expires_at').notNull(),
  },
  (t) => [index('username_redirects_user_idx').on(t.userId)],
)

/** Social networks of a profile (US-82): an identifier per network, the website its https URL; deleted with the account. */
export const userSocialLinks = pgTable(
  'user_social_links',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    platform: text('platform').notNull(),
    handle: text('handle').notNull(),
    updatedAt: at('updated_at').notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.platform] }),
    check(
      'user_social_links_platform_check',
      sql`${t.platform} in ('twitch', 'youtube', 'x', 'bluesky', 'instagram', 'tiktok', 'reddit', 'discord', 'website')`,
    ),
  ],
)

/** Server sessions: the sealed cookie carries a 256-bit id, only its SHA-256 is stored (ADR-010). */
export const sessions = pgTable(
  'sessions',
  {
    idHash: text('id_hash').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
    lastSeenAt: at('last_seen_at').notNull().defaultNow(),
    expiresAt: at('expires_at').notNull(),
    revokedAt: at('revoked_at'),
    mfaVerifiedAt: at('mfa_verified_at'),
    reauthAt: at('reauth_at'),
    userAgentSummary: text('user_agent_summary'),
  },
  (t) => [index('sessions_user_idx').on(t.userId), index('sessions_expires_idx').on(t.expiresAt)],
)

/** 10 single-use staff recovery codes, made when the TOTP is enabled; only their SHA-256 is stored. */
export const mfaRecoveryCodes = pgTable(
  'mfa_recovery_codes',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    codeHash: text('code_hash').notNull(),
    usedAt: at('used_at'),
  },
  (t) => [primaryKey({ columns: [t.userId, t.codeHash] })],
)

/** Single-use email links: 256-bit token, only its SHA-256 is stored (08-securite.md § 3). */
export const emailTokens = pgTable(
  'email_tokens',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    newEmail: text('new_email'), // email_change only
    expiresAt: at('expires_at').notNull(),
    usedAt: at('used_at'),
    createdAt: createdAt(),
  },
  (t) => [
    index('email_tokens_user_idx').on(t.userId),
    check('email_tokens_type_check', sql`${t.type} in ('verify', 'reset', 'email_change', 'deletion_cancel')`),
  ],
)

/**
 * Beta invitations (US-56.4): single-use sign-up link valid 14 days, only the SHA-256 of its token is stored.
 * `email_hmac`: keyed fingerprint of the invited email, never the email itself (privacy policy).
 */
export const betaInvites = pgTable(
  'beta_invites',
  {
    id: id(),
    emailHmac: text('email_hmac').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    invitedBy: uuid('invited_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    expiresAt: at('expires_at').notNull(),
    usedAt: at('used_at'),
  },
  (t) => [index('beta_invites_invited_by_idx').on(t.invitedBy)],
)

/** Waiting list of the beta (US-56.4), one entry per email ignoring case. */
export const waitlistEntries = pgTable(
  'waitlist_entries',
  {
    id: id(),
    email: text('email').notNull(),
    locale: text('locale').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('waitlist_entries_email_unique').on(sql`lower(${t.email})`),
    check('waitlist_entries_locale_check', sql`${t.locale} in ('en', 'fr')`),
  ],
)

/** Settings editable from the admin (thresholds, `features.*` flags, hero…). */
export const siteSettings = pgTable('site_settings', {
  key: text('key').primaryKey(),
  value: jsonb('value').notNull(),
  updatedBy: uuid('updated_by').references(() => users.id, { onDelete: 'set null' }),
  updatedAt: at('updated_at').notNull().defaultNow(),
})

/** Game versions of the catalogue (02 § Galerie), seeded by migration 0009; archived ones are hidden. */
export const gameVersions = pgTable('game_versions', {
  id: id(),
  slug: text('slug').notNull().unique(), // URL /v/{slug}
  nameEn: text('name_en').notNull(),
  nameFr: text('name_fr').notNull(),
  position: integer('position').notNull(),
  archived: boolean('archived').notNull().default(false),
  createdAt: createdAt(),
})

/** Tags, normalised (US-11.1): `slug` is the normalised form, searched by prefix. */
export const tags = pgTable(
  'tags',
  {
    id: id(),
    slug: text('slug').notNull().unique(),
    label: text('label').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('tags_slug_prefix_idx').on(t.slug.op('text_pattern_ops')),
    // Typos of a search (ADR-007): the `%` operator of pg_trgm, similarity ≥ 0.3
    index('tags_slug_trgm_idx').using('gin', t.slug.op('gin_trgm_ops')),
  ],
)

/**
 * Zones dictionary (US-57), seeded from docs/seed/zones.csv (migration 0011). Searched on both names and the aliases,
 * accents ignored and typos tolerated (pg_trgm, unaccent: migration 0010). `pending`: typed freely, to review.
 * `continent`: the two lists of the Zone field (T-57o); null for the zones of other continents, typed instead.
 */
export const zones = pgTable(
  'zones',
  {
    id: id(),
    slug: text('slug').notNull().unique(),
    nameEn: text('name_en').notNull(),
    nameFr: text('name_fr').notNull(),
    aliases: text('aliases')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    status: text('status').notNull().default('active'),
    continent: text('continent'),
    createdAt: createdAt(),
  },
  (t) => [
    check('zones_continent_check', sql`${t.continent} in ('kalimdor', 'eastern-kingdoms')`),
    check('zones_status_check', sql`${t.status} in ('active', 'pending')`),
    // Typos of a search (ADR-007): each name as searched (lower case, no accents), for the `%` operator of pg_trgm
    index('zones_name_en_trgm_idx').using('gin', sql`public.f_unaccent(lower(${t.nameEn})) gin_trgm_ops`),
    index('zones_name_fr_trgm_idx').using('gin', sql`public.f_unaccent(lower(${t.nameFr})) gin_trgm_ops`),
  ],
)

/**
 * Captures (03-architecture.md § Modèle de données), created `processing` by the upload request (T-21) with the
 * declared file; `uploaded_at` set by `complete` with the title and the version; size and dimensions of the cleaned
 * original and luminances (0–1, 07-design.md § Texte sur image) set by the processing (T-22b). The other columns
 * arrive with their tasks (expand).
 */
export const photos = pgTable(
  'photos',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    gameVersionId: uuid('game_version_id').references(() => gameVersions.id),
    title: text('title'),
    description: text('description'),
    // Word of the caption shown as a quest word (US-81.9, T-74c), set by an admin; null otherwise
    questHighlight: text('quest_highlight'),
    status: text('status').notNull().default('processing'),
    mime: text('mime').notNull(),
    bytes: integer('bytes').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    lumaBl: real('luma_bl'),
    lumaTr: real('luma_tr'),
    /** Max score of the automatic moderation (US-50), null when the provider did not answer. */
    moderationScore: real('moderation_score'),
    publishedAt: at('published_at'),
    /** Focal point chosen by the author (US-13.1), 0–1 from the left and the top; null: the centre (US-13.2). */
    focalX: real('focal_x'),
    focalY: real('focal_y'),
    // Written by the likes (T-40a) and the HD downloads (T-34a); the grids sort on them (US-20.3)
    likesCount: integer('likes_count').notNull().default(0),
    downloadsCount: integer('downloads_count').notNull().default(0),
    /** Visible comments (US-31), written with them (T-41a). */
    commentsCount: integer('comments_count').notNull().default(0),
    /** Highest quality tier the author was told of (US-71.4: once per tier), 0 (Poor) to 4 (Legendary); never lowered. */
    qualityTierNotified: integer('quality_tier_notified').notNull().default(0),
    uploadedAt: at('uploaded_at'),
    createdAt: createdAt(),
    /** Title (A) and description (C), ADR-007; the zone and the character are searched on photo_metadata. */
    searchVector: tsvector('search_vector').generatedAlwaysAs(
      sql.raw(`${words('title', 'A')} || ${words('description', 'C')}`),
    ),
  },
  (t) => [
    index('photos_search_idx').using('gin', t.searchVector),
    check(
      'photos_status_check',
      sql`${t.status} in ('processing', 'failed', 'pending_review', 'published', 'rejected', 'hidden')`,
    ),
    check(
      'photos_uploaded_check',
      sql`${t.uploadedAt} is null or (${t.title} is not null and ${t.gameVersionId} is not null)`,
    ),
    index('photos_user_idx').on(t.userId, t.createdAt),
    index('photos_game_version_idx').on(t.gameVersionId),
    // The grids (03 § Modèle de données): the published captures of a version, most recent first
    index('photos_grid_idx')
      .on(t.gameVersionId, t.publishedAt.desc(), t.id.desc())
      .where(sql`${t.status} = 'published'`),
    // Uploads never completed: the concurrent ones (3 per account) and the orphans of the hourly cron (US-10.7)
    index('photos_incomplete_idx')
      .on(t.createdAt)
      .where(sql`${t.uploadedAt} is null`),
  ],
)

/** In-app notifications (US-35): created by the `notifications` consumer, purged after 6 months (US-35.5). */
export const notifications = pgTable(
  'notifications',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    payload: jsonb('payload').notNull(),
    readAt: at('read_at'),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      'notifications_type_check',
      sql`${t.type} in ('like', 'comment', 'follow', 'moderation', 'quality', 'contest')`,
    ),
    index('notifications_user_idx').on(t.userId, t.createdAt),
    index('notifications_created_idx').on(t.createdAt), // daily purge
  ],
)

/** Insert-only audit log: the application role has neither UPDATE nor DELETE (migration 0001). */
export const auditLog = pgTable(
  'audit_log',
  {
    id: id(),
    actorId: uuid('actor_id').references(() => users.id, { onDelete: 'set null' }),
    // `deleted:<8 hex>` of a purged staff account (US-09.2, Q109): its entries stay linked, nobody named
    actorRef: text('actor_ref'),
    action: text('action').notNull(),
    targetType: text('target_type').notNull(),
    targetId: text('target_id').notNull(),
    before: jsonb('before'),
    after: jsonb('after'),
    ipHash: text('ip_hash'),
    createdAt: createdAt(),
  },
  (t) => [
    index('audit_log_target_idx').on(t.targetType, t.targetId),
    index('audit_log_actor_idx').on(t.actorId),
    index('audit_log_created_idx').on(t.createdAt),
  ],
)

/** Strict limits over long windows (hour, day); the key is an HMAC (action + account or IP). */
export const rateLimitCounters = pgTable(
  'rate_limit_counters',
  {
    keyHmac: text('key_hmac').notNull(),
    windowStart: at('window_start').notNull(),
    count: integer('count').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.keyHmac, t.windowStart] }), index('rate_limit_window_idx').on(t.windowStart)],
)

/** Donations (v1.1, `features.donations` flag disabled): no mandatory link to an account. */
export const donations = pgTable(
  'donations',
  {
    id: id(),
    providerRef: text('provider_ref').notNull().unique(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    donorEmail: text('donor_email'),
    amountCents: integer('amount_cents').notNull(),
    currency: text('currency').notNull(),
    status: text('status').notNull(),
    badgeOptIn: boolean('badge_opt_in').notNull().default(false),
    createdAt: createdAt(),
    confirmedAt: at('confirmed_at'),
  },
  (t) => [
    check('donations_status_check', sql`${t.status} in ('pending', 'succeeded', 'failed', 'canceled')`),
    check('donations_amount_check', sql`${t.amountCents} > 0`),
    check('donations_currency_check', sql`${t.currency} ~ '^[A-Z]{3}$'`),
  ],
)

/**
 * Moderation decisions (US-50.6, US-52): the automatic one of each capture (source `auto`, raw scores, once per
 * target), then the moderators' (T-58). Kept 1 year; the moderator's id is pseudonymised at account deletion (US-09.2).
 */
export const moderationDecisions = pgTable(
  'moderation_decisions',
  {
    id: id(),
    targetType: text('target_type').notNull(),
    targetId: uuid('target_id').notNull(), // no foreign key: the decision outlives a deleted capture
    decision: text('decision').notNull(),
    source: text('source').notNull(),
    moderatorId: uuid('moderator_id').references(() => users.id, { onDelete: 'set null' }),
    reason: text('reason'),
    scores: jsonb('scores'),
    createdAt: createdAt(),
  },
  (t) => [
    check('moderation_decisions_target_check', sql`${t.targetType} in ('photo', 'avatar')`),
    check('moderation_decisions_decision_check', sql`${t.decision} in ('published', 'pending_review', 'rejected')`),
    check('moderation_decisions_source_check', sql`${t.source} in ('auto', 'manual')`),
    // One automatic decision per target: a replayed message records nothing more (US-14.2)
    uniqueIndex('moderation_decisions_auto_idx')
      .on(t.targetType, t.targetId)
      .where(sql`${t.source} = 'auto'`),
    index('moderation_decisions_target_idx').on(t.targetId),
    index('moderation_decisions_moderator_idx').on(t.moderatorId),
    index('moderation_decisions_created_idx').on(t.createdAt), // yearly purge
  ],
)

/**
 * Details of a capture given at upload (US-11, 03-architecture.md § Modèle de données): zone of the dictionary or a
 * free one awaiting review (US-11.3, US-57), in-game time, settings, character, caption. One row per completed capture.
 */
export const photoMetadata = pgTable(
  'photo_metadata',
  {
    photoId: uuid('photo_id')
      .primaryKey()
      .references(() => photos.id, { onDelete: 'cascade' }),
    zoneId: uuid('zone_id').references(() => zones.id),
    zoneCustom: text('zone_custom'),
    inGameTime: text('in_game_time'),
    graphicsSettings: text('graphics_settings'),
    characterName: text('character_name'),
    caption: text('caption'),
    /** Character and free zone (B), ADR-007: a generated column only reads its own row. */
    searchVector: tsvector('search_vector').generatedAlwaysAs(
      sql.raw(`${words('character_name', 'B')} || ${words('zone_custom', 'B')}`),
    ),
  },
  (t) => [
    index('photo_metadata_search_idx').using('gin', t.searchVector),
    index('photo_metadata_zone_idx').on(t.zoneId),
    // The free zones to review (US-57)
    index('photo_metadata_zone_custom_idx')
      .on(t.zoneCustom)
      .where(sql`${t.zoneCustom} is not null`),
  ],
)

/**
 * Comments (US-31): flat, plain text of 1 to 1 000 characters, editable 15 minutes by their author (`edited_at`),
 * deleted for good; `hidden` by the moderation (T-50). The counter of photos follows them in the same statement.
 */
export const comments = pgTable(
  'comments',
  {
    id: id(),
    photoId: uuid('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** The comment answered, always a root one: one level of replies (T-57y, Q117); its deletion takes them. */
    parentId: uuid('parent_id').references((): AnyPgColumn => comments.id, { onDelete: 'cascade' }),
    body: text('body').notNull(),
    status: text('status').notNull().default('visible'),
    likesCount: integer('likes_count').notNull().default(0),
    /** Deleted while it had replies: kept as « [deleted] », text emptied, until its last reply goes (Q117). */
    deletedAt: at('deleted_at'),
    editedAt: at('edited_at'),
    createdAt: createdAt(),
  },
  (t) => [
    check('comments_status_check', sql`${t.status} in ('visible', 'hidden')`),
    index('comments_photo_idx').on(t.photoId, t.createdAt.desc(), t.id.desc()),
    index('comments_user_idx').on(t.userId),
    index('comments_parent_idx').on(t.parentId, t.createdAt),
  ],
)

/** Likes (US-30): one per member and capture, the counter of photos follows them in the same statement. */
export const likes = pgTable(
  'likes',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    photoId: uuid('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.photoId] }), index('likes_photo_idx').on(t.photoId)],
)

/** Likes of the comments (T-57x, Q116): one per member and comment, the counter of comments follows them. */
export const commentLikes = pgTable(
  'comment_likes',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    commentId: uuid('comment_id')
      .notNull()
      .references(() => comments.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.commentId] }), index('comment_likes_comment_idx').on(t.commentId)],
)

/** Photographer follows (US-33, T-60, v1.x behind features.follows). */
export const follows = pgTable(
  'follows',
  {
    followerId: uuid('follower_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    followedId: uuid('followed_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.followerId, t.followedId] }),
    index('follows_followed_idx').on(t.followedId),
    check('follows_not_self_check', sql`${t.followerId} <> ${t.followedId}`),
  ],
)

/** Member collections (US-34, T-61, v1.x behind features.collections). */
export const collections = pgTable(
  'collections',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    isPublic: boolean('is_public').notNull().default(false),
    createdAt: createdAt(),
    updatedAt: at('updated_at').notNull().defaultNow(),
  },
  (t) => [index('collections_user_idx').on(t.userId)],
)

/** Captures inside a collection (US-34, US-12.2): deleted captures cascade out. */
export const collectionPhotos = pgTable(
  'collection_photos',
  {
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => collections.id, { onDelete: 'cascade' }),
    photoId: uuid('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'cascade' }),
    addedAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.collectionId, t.photoId] }), index('collection_photos_photo_idx').on(t.photoId)],
)

/** Precomputed leaderboard snapshots (US-22.4, T-63, cron every 5 min, v1.x behind features.leaderboard). */
export const leaderboardSnapshots = pgTable(
  'leaderboard_snapshots',
  {
    period: text('period').notNull(), // 'week' | 'month' | 'all'
    versionSlug: text('version_slug').notNull(), // 'all' or game_versions.slug
    photoId: uuid('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    rank: integer('rank').notNull(),
    likes: integer('likes').notNull(),
    totalInPeriod: integer('total_in_period').notNull(),
    computedAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.period, t.versionSlug, t.photoId] }),
    index('leaderboard_snapshots_rank_idx').on(t.period, t.versionSlug, t.rank),
  ],
)

/** Contests (US-40, US-44, US-46, T-64a, v1.x behind features.contests). */
export const contests = pgTable(
  'contests',
  {
    id: id(),
    slug: text('slug').notNull(),
    titleEn: text('title_en').notNull(),
    titleFr: text('title_fr').notNull(),
    descriptionEn: text('description_en').notNull(),
    descriptionFr: text('description_fr').notNull(),
    theme: text('theme').notNull(),
    bannerPhotoId: uuid('banner_photo_id').references(() => photos.id, { onDelete: 'set null' }),
    bannerLuminance: real('banner_luminance'),
    criteria: jsonb('criteria').notNull().default({}),
    blindVote: boolean('blind_vote').notNull().default(false),
    status: text('status').notNull().default('draft'),
    startsAt: at('starts_at').notNull(),
    endsAt: at('ends_at').notNull(),
    extendedOnce: boolean('extended_once').notNull().default(false),
    judgingEndsAt: at('judging_ends_at'),
    closedAt: at('closed_at'),
    cancelledAt: at('cancelled_at'),
    cancelReason: text('cancel_reason'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('contests_slug_unique').on(t.slug),
    index('contests_status_idx').on(t.status),
    check(
      'contests_status_check',
      sql`${t.status} in ('draft', 'scheduled', 'open', 'judging', 'closed', 'cancelled')`,
    ),
  ],
)

/** Contest participations (US-41, US-44, US-46, T-64a/b). */
export const contestEntries = pgTable(
  'contest_entries',
  {
    id: id(),
    contestId: uuid('contest_id')
      .notNull()
      .references(() => contests.id, { onDelete: 'cascade' }),
    photoId: uuid('photo_id').references(() => photos.id, { onDelete: 'set null' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('active'),
    score: integer('score').notNull().default(0),
    rank: integer('rank'),
    disqualifyReason: text('disqualify_reason'),
    cheatAlert: boolean('cheat_alert').notNull().default(false),
    photoRemovedAt: at('photo_removed_at'),
    submittedAt: createdAt(),
  },
  (t) => [
    index('contest_entries_contest_status_idx').on(t.contestId, t.status),
    index('contest_entries_contest_user_idx').on(t.contestId, t.userId),
    check('contest_entries_status_check', sql`${t.status} in ('active', 'withdrawn', 'disqualified', 'released')`),
  ],
)

/** Anti-cheat like signals for open contests (US-43.1, T-64c): purged 30 days after contest closes. */
export const contestLikeSignals = pgTable(
  'contest_like_signals',
  {
    contestId: uuid('contest_id')
      .notNull()
      .references(() => contests.id, { onDelete: 'cascade' }),
    entryId: uuid('entry_id')
      .notNull()
      .references(() => contestEntries.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    ipHash: text('ip_hash').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    primaryKey({ columns: [t.entryId, t.userId] }),
    index('contest_like_signals_contest_idx').on(t.contestId),
    index('contest_like_signals_entry_ip_idx').on(t.entryId, t.ipHash),
  ],
)

/** Earned user badges (US-45.1 contest podium/participation, T-72 Easter egg, T-73 secrets). */
export const userBadges = pgTable(
  'user_badges',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    badgeKey: text('badge_key').notNull(),
    contestId: uuid('contest_id').references(() => contests.id, { onDelete: 'set null' }),
    awardedAt: createdAt(),
  },
  (t) => [uniqueIndex('user_badges_unique').on(t.userId, t.badgeKey, t.contestId)],
)

/** GDPR data export requests (US-06, T-65): 1 export per 7 days, signed download link valid 7 days. */
export const dataExports = pgTable(
  'data_exports',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('ready'),
    requestedAt: createdAt(),
    completedAt: at('completed_at'),
    expiresAt: at('expires_at').notNull(),
  },
  (t) => [
    index('data_exports_user_idx').on(t.userId, t.requestedAt),
    check('data_exports_status_check', sql`${t.status} in ('pending', 'ready', 'failed')`),
  ],
)

/** Legal / Terms versions (US-74.2, US-74.3, v1.x, T-70): effective date >= J+15 on publish. */
export const legalVersions = pgTable('legal_versions', {
  version: text('version').primaryKey(),
  summaryEn: text('summary_en').notNull(),
  summaryFr: text('summary_fr').notNull(),
  effectiveAt: at('effective_at').notNull(),
  publishedBy: uuid('published_by').references(() => users.id, { onDelete: 'set null' }),
  createdAt: createdAt(),
})

/** In-app moderation appeals (US-52.4, US-52.5, v1.x, T-71): 1 appeal per decision within 6 months. */
export const appeals = pgTable(
  'appeals',
  {
    id: id(),
    decisionId: uuid('decision_id')
      .notNull()
      .unique()
      .references(() => moderationDecisions.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    message: text('message').notNull(),
    status: text('status').notNull().default('pending'),
    handledBy: uuid('handled_by').references(() => users.id, { onDelete: 'set null' }),
    resolutionReason: text('resolution_reason'),
    createdAt: createdAt(),
    resolvedAt: at('resolved_at'),
  },
  (t) => [
    index('appeals_status_idx').on(t.status, t.createdAt),
    check('appeals_status_check', sql`${t.status} in ('pending', 'upheld', 'overturned')`),
  ],
)

/** Secret quests (US-81, v1.x, T-73, T-74 behind features.secrets). */
export const secretQuests = pgTable(
  'secret_quests',
  {
    id: id(),
    slug: text('slug').notNull().unique(),
    titleEn: text('title_en').notNull(),
    titleFr: text('title_fr').notNull(),
    // Terminal intro shown on opening (US-81.1); set by the admin, nullable until T-74e
    introEn: text('intro_en'),
    introFr: text('intro_fr'),
    // Name of the Konami loot object (US-80.1); nullable: the window falls back to "Legendary Shot"
    objectNameEn: text('object_name_en'),
    objectNameFr: text('object_name_fr'),
    badgeKey: text('badge_key').notNull().default('secret_keeper'),
    status: text('status').notNull().default('draft'),
    startsAt: at('starts_at'),
    endsAt: at('ends_at'),
    createdAt: createdAt(),
  },
  (t) => [
    check('secret_quests_status_check', sql`${t.status} in ('draft', 'active', 'closed')`),
    check('secret_quests_intro_length', sql`char_length(${t.introEn}) <= 1000 and char_length(${t.introFr}) <= 1000`),
    check(
      'secret_quests_object_name_length',
      sql`char_length(${t.objectNameEn}) <= 60 and char_length(${t.objectNameFr}) <= 60`,
    ),
  ],
)

export const secretSteps = pgTable(
  'secret_steps',
  {
    id: id(),
    questId: uuid('quest_id')
      .notNull()
      .references(() => secretQuests.id, { onDelete: 'cascade' }),
    stepOrder: integer('step_order').notNull(),
    triggerType: text('trigger_type').notNull().default('text'),
    requiredContext: text('required_context'),
    answerHmac: text('answer_hmac').notNull(),
    clueEn: text('clue_en').notNull(),
    clueFr: text('clue_fr').notNull(),
  },
  (t) => [uniqueIndex('secret_steps_quest_order_unique').on(t.questId, t.stepOrder)],
)

export const secretProgress = pgTable(
  'secret_progress',
  {
    questId: uuid('quest_id')
      .notNull()
      .references(() => secretQuests.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    currentStep: integer('current_step').notNull().default(1),
    completedAt: at('completed_at'),
    showInHall: boolean('show_in_hall').notNull().default(true),
  },
  (t) => [primaryKey({ columns: [t.questId, t.userId] })],
)

/**
 * Downloads of an original (US-23.1, 03 § Modèle): one row per member, capture and UTC day, so the counter of the
 * capture goes up once; purged after 30 days (the counter keeps them).
 */
export const downloads = pgTable(
  'downloads',
  {
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    photoId: uuid('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'cascade' }),
    day: date('day', { mode: 'string' }).notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.photoId, t.day] }),
    index('downloads_photo_idx').on(t.photoId),
    index('downloads_day_idx').on(t.day),
  ],
)

/** Tags of a capture (US-11.1), 10 at most (checked by the use case). */
export const photoTags = pgTable(
  'photo_tags',
  {
    photoId: uuid('photo_id')
      .notNull()
      .references(() => photos.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
  },
  (t) => [primaryKey({ columns: [t.photoId, t.tagId] }), index('photo_tags_tag_idx').on(t.tagId)],
)

/** Content and profile reports (US-51, T-50): one per reporter and target. */
export const reports = pgTable(
  'reports',
  {
    id: id(),
    reporterId: uuid('reporter_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    targetType: text('target_type').notNull(),
    targetId: uuid('target_id').notNull(),
    reason: text('reason').notNull(),
    comment: text('comment'),
    // reporter verified for more than 7 days and not sanctioned when reporting: counts for the automatic hiding
    eligible: boolean('eligible').notNull(),
    // set when a moderator decides on the target (T-51a): the report leaves the queue
    resolvedAt: at('resolved_at'),
    createdAt: createdAt(),
  },
  (t) => [
    check('reports_target_check', sql`${t.targetType} in ('photo', 'comment', 'profile')`),
    check(
      'reports_reason_check',
      sql`${t.reason} in ('nudity', 'violence', 'hate', 'spam', 'copyright', 'personal_info', 'other')`,
    ),
    uniqueIndex('reports_unique_idx').on(t.reporterId, t.targetType, t.targetId),
    index('reports_target_idx').on(t.targetType, t.targetId),
    index('reports_open_idx')
      .on(t.createdAt)
      .where(sql`${t.resolvedAt} is null`),
  ],
)

/** Sanctions of an account (US-53, T-52): warning, suspension until `ends_at`, ban (T-52b); lifted early or not. */
export const sanctions = pgTable(
  'sanctions',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    endsAt: at('ends_at'),
    reason: text('reason').notNull(),
    rule: text('rule').notNull(),
    moderatorId: uuid('moderator_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    liftedAt: at('lifted_at'),
    liftedBy: uuid('lifted_by').references(() => users.id, { onDelete: 'set null' }),
  },
  (t) => [
    check('sanctions_type_check', sql`${t.type} in ('warning', 'suspension', 'ban')`),
    index('sanctions_user_idx').on(t.userId),
    index('sanctions_moderator_idx').on(t.moderatorId),
    index('sanctions_lifted_by_idx').on(t.liftedBy),
  ],
)

/** Keyed fingerprints of a banned account (US-53.5, T-52b): its email and OAuth identities may not sign up for 1 year. */
export const bannedIdentities = pgTable(
  'banned_identities',
  {
    id: id(),
    // HMAC (IP_HASH_KEY) of `email:{lower-case email}`, null for an account without email (Battle.net)
    emailHmac: text('email_hmac'),
    // HMAC of `oauth:{provider}:{subject}` for each linked identity
    oauthSubjectHmacs: text('oauth_subject_hmacs')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    // the ban sanction it comes from: lifting the ban removes it; the fingerprints outlive the purge of the account
    reasonRef: uuid('reason_ref').references(() => sanctions.id, { onDelete: 'set null' }), // outlives a purged account
    expiresAt: at('expires_at').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    index('banned_identities_email_idx').on(t.emailHmac),
    index('banned_identities_subjects_idx').using('gin', t.oauthSubjectHmacs),
    index('banned_identities_reason_idx').on(t.reasonRef),
  ],
)

/** Bug reports (US-60, T-54a/T-54b): persisted on reception, relayed through FEEDBACK_QUEUE, kept 12 months. */
export const bugReports = pgTable(
  'bug_reports',
  {
    id: id(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    ipHash: text('ip_hash').notNull(),
    category: text('category').notNull(),
    body: text('body').notNull(),
    pageUrl: text('page_url'),
    userAgent: text('user_agent'),
    screenshotKey: text('screenshot_key'),
    fingerprint: text('fingerprint').notNull(),
    duplicateOf: uuid('duplicate_of').references((): AnyPgColumn => bugReports.id, { onDelete: 'set null' }),
    status: text('status').notNull().default('queued'),
    githubIssueNumber: integer('github_issue_number'),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      'bug_reports_category_check',
      sql`${t.category} in ('upload_failed', 'display', 'search', 'social', 'cant_sign_in', 'other')`,
    ),
    check('bug_reports_status_check', sql`${t.status} in ('queued', 'sent', 'duplicate', 'spam', 'held')`),
    index('bug_reports_user_idx').on(t.userId),
    index('bug_reports_fingerprint_idx').on(t.fingerprint, t.createdAt),
    index('bug_reports_status_created_idx').on(t.status, t.createdAt),
    index('bug_reports_duplicate_of_idx').on(t.duplicateOf),
  ],
)
