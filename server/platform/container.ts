import type { Db } from '../db/client'
import { outboxRelay, type QueueProducers } from '../db/outbox'
import { dbRateLimiter } from '../db/rate-limiter'
import { drizzleUnitOfWork } from '../db/unit-of-work'
import {
  decideModeration,
  drizzleAppealsRepository,
  drizzleModerationQueue,
  listPendingAppeals,
  resolveAppeal,
  submitAppeal,
  banAccount,
  inspectCapture,
  liftBan,
  liftSuspension,
  removeAbusiveLink,
  sanctionAccount,
  undoDecision,
  drizzleReportsRepository,
  listModerationQueue,
  reportContent,
  type CaptureImages,
} from '../modules/moderation'
import {
  argon2idHasher,
  battlenetOAuthProvider,
  completeOAuthSignup,
  fakeOAuthProvider,
  googleOAuthProvider,
  oauthCallback,
  type OAuthProviderName,
  startOAuth,
  drizzleIdentityRepository,
  fakeHumanVerifier,
  forgotPassword,
  changeUsername,
  getProfile,
  updateProfile,
  hibpBreachChecker,
  joinWaitlist,
  listSessions,
  resendVerification,
  usernameAvailability,
  resetPassword,
  changePassword,
  aesGcmSecretBox,
  hmacFingerprint,
  startMfaSetup,
  mfaStatus,
  verifyMfa,
  challengeMfa,
  reauth,
  listAuditLog,
  drizzleAuditReader,
  listWaitlist,
  promoteWaitlistEntry,
  sendBetaInvite,
  drizzleAdminInvitesRepository,
  fakeMailer,
  resendMailer,
  resetUserMfa,
  searchUsers,
  setUserRole,
  getSocialLinks,
  setSocialLinks,
  getAccount,
  requestEmailChange,
  confirmEmailChange,
  acceptCurrentTerms,
  cancelAccountDeletion,
  claimNinjaLooter,
  downloadDataExport,
  drizzleBadgesRepository,
  drizzleDataExportRepository,
  drizzleLegalVersionsRepository,
  getLegalStatus,
  publishLegalVersion,
  requestAccountDeletion,
  requestDataExport,
  unlinkOAuth,
  resolveSession,
  revokeOtherSessions,
  revokeSession,
  signin,
  signout,
  signup,
  turnstileVerifier,
  verifyEmail,
} from '../modules/identity'
import {
  createGameVersion,
  createZone,
  deleteGameVersion,
  drizzleAdminCatalogRepository,
  drizzleCatalogRepository,
  listAllGameVersions,
  listCustomZones,
  mergeCustomZone,
  updateGameVersion,
  ensureTags,
  findZone,
  tagSlugs,
  zoneById,
  zoneByName,
  closestNames,
  listGameVersions,
  listZones,
  suggestTags,
  suggestZones,
} from '../modules/catalog'
import {
  browseGrid,
  authorCaptures,
  followingFeed,
  myLikedCaptures,
  drizzleGalleryRepository,
  drizzleLeaderboardRepository,
  getLeaderboard,
  relatedPhotos,
  searchPhotos,
  readSitemap,
  objectSitemapStore,
  viewHome,
  setQuestHighlight,
  drizzleQuestHighlightRepository,
  viewPhoto,
} from '../modules/gallery'
import {
  completeUpload,
  drizzleMediaRepository,
  memoryBucket,
  r2ObjectStorage,
  requestUploadUrl,
  requestDownload,
  drizzleDownloadLog,
  serveImage,
  listMyCaptures,
  getMyCapture,
  requestAvatarUpload,
  completeAvatarUpload,
  serveAvatar,
  editCapture,
  deleteCapture,
  cloudflareCachePurger,
  removeImages,
  restorable,
  restoreImages,
  trashCapture,
  type R2Bucket,
} from '../modules/media'
import {
  addAdminSecretStep,
  attemptSecretStep,
  createAdminSecretQuest,
  drizzleAdminSecretsRepository,
  drizzleSecretsRepository,
  getActiveQuest,
  getHallOfSeekers,
  getLandmark,
  listAdminSecretQuests,
  setAdminSecretQuestStatus,
  setAdminSecretQuestTexts,
  withdrawFromHall,
} from '../modules/secrets'
import { drizzleAchievementsRepository, getMyAchievements, getUserAchievements } from '../modules/achievements'
import {
  createDonationCheckout,
  drizzleDonationsRepository,
  fakeDonationProvider,
  getDonationStatus,
  handleDonationWebhook,
  listMyDonations,
} from '../modules/donations'
import {
  cancelContest,
  createContest,
  disqualifyContestEntry,
  drizzleContestEntriesRepository,
  drizzleContestScoringRepository,
  drizzleContestsRepository,
  getContestWinnerForPhoto,
  getPublicContest,
  listAdminContests,
  listContestEntries,
  listEligibility,
  listPublicContests,
  publishContest,
  recordContestLikeSignal,
  submitEntry,
  updateContest,
  withdrawEntry,
} from '../modules/contests'
import {
  drizzleDigestRepository,
  drizzleNotificationsRepository,
  listNotifications,
  markAllRead,
  markRead,
  unreadCount,
  unsubscribeWeeklyDigest,
} from '../modules/notifications'
import {
  drizzleAdminSettingsRepository,
  getAdminSettings,
  MAX_HERO_LUMINANCE,
  readOnlyFlag,
  updateAdminSetting,
  type SiteSettings,
} from '../modules/settings'
import {
  addPhotoToCollection,
  createCollection,
  deleteCollection,
  deleteComment,
  drizzleCollectionsRepository,
  drizzleCommentsRepository,
  drizzleFollowsRepository,
  drizzleLikesRepository,
  editComment,
  followUser,
  getCollection,
  getFollowState,
  likeComment,
  likePhoto,
  listComments,
  listMyCollections,
  listUserCollections,
  postComment,
  removePhotoFromCollection,
  suggestedPhotographers,
  unfollowUser,
  unlikePhoto,
  updateCollection,
  viewLike,
} from '../modules/social'
import {
  drizzleBugReportRepository,
  getBugReportStatus,
  listAdminBugReports,
  markBugReportSpam,
  submitBugReport,
} from '../modules/feedback'
import { systemClock, type Clock } from './clock'
import { EMAIL_FROM, FAKE_IP_HASH_KEY, requiredSecret as required, type Config } from './config'
import { uuidV7Generator, type IdGenerator } from './ids'
import { createLogger, type Logger } from './logger'

type UseCase<F extends (deps: never) => unknown> = ReturnType<F>

/** Composition root: builds, per request, the dependencies of the use cases (10-clean-architecture.md § 5). */
export interface Container {
  config: Config
  clock: Clock
  ids: IdGenerator
  logger: Logger
  catalog: {
    listGameVersions: UseCase<typeof listGameVersions>
    suggestTags: UseCase<typeof suggestTags>
    suggestZones: UseCase<typeof suggestZones>
    listZones: UseCase<typeof listZones>
    adminListVersions: UseCase<typeof listAllGameVersions>
    adminCreateVersion: UseCase<typeof createGameVersion>
    adminUpdateVersion: UseCase<typeof updateGameVersion>
    adminDeleteVersion: UseCase<typeof deleteGameVersion>
    adminListCustomZones: UseCase<typeof listCustomZones>
    adminMergeZone: UseCase<typeof mergeCustomZone>
    adminCreateZone: UseCase<typeof createZone>
  }
  gallery: {
    browseGrid: UseCase<typeof browseGrid>
    authorCaptures: UseCase<typeof authorCaptures>
    followingFeed: UseCase<typeof followingFeed>
    myLikedCaptures: UseCase<typeof myLikedCaptures>
    searchPhotos: UseCase<typeof searchPhotos>
    readSitemap: UseCase<typeof readSitemap>
    viewPhoto: UseCase<typeof viewPhoto>
    setQuestHighlight: UseCase<typeof setQuestHighlight>
    relatedPhotos: UseCase<typeof relatedPhotos>
    viewHome: UseCase<typeof viewHome>
    leaderboard: UseCase<typeof getLeaderboard>
  }
  media: {
    requestUploadUrl: UseCase<typeof requestUploadUrl>
    requestDownload: UseCase<typeof requestDownload>
    completeUpload: UseCase<typeof completeUpload>
    serveImage: UseCase<typeof serveImage>
    listMyCaptures: UseCase<typeof listMyCaptures>
    getMyCapture: UseCase<typeof getMyCapture>
    requestAvatarUpload: UseCase<typeof requestAvatarUpload>
    completeAvatarUpload: UseCase<typeof completeAvatarUpload>
    serveAvatar: UseCase<typeof serveAvatar>
    editCapture: UseCase<typeof editCapture>
    deleteCapture: UseCase<typeof deleteCapture>
  }
  social: {
    likePhoto: UseCase<typeof likePhoto>
    unlikePhoto: UseCase<typeof unlikePhoto>
    viewLike: UseCase<typeof viewLike>
    listComments: UseCase<typeof listComments>
    postComment: UseCase<typeof postComment>
    editComment: UseCase<typeof editComment>
    deleteComment: UseCase<typeof deleteComment>
    likeComment: UseCase<typeof likeComment>
    followUser: UseCase<typeof followUser>
    unfollowUser: UseCase<typeof unfollowUser>
    getFollowState: UseCase<typeof getFollowState>
    suggestedPhotographers: UseCase<typeof suggestedPhotographers>
    listMyCollections: UseCase<typeof listMyCollections>
    listUserCollections: UseCase<typeof listUserCollections>
    createCollection: UseCase<typeof createCollection>
    getCollection: UseCase<typeof getCollection>
    updateCollection: UseCase<typeof updateCollection>
    deleteCollection: UseCase<typeof deleteCollection>
    addPhotoToCollection: UseCase<typeof addPhotoToCollection>
    removePhotoFromCollection: UseCase<typeof removePhotoFromCollection>
  }
  notifications: {
    list: UseCase<typeof listNotifications>
    unreadCount: UseCase<typeof unreadCount>
    markRead: UseCase<typeof markRead>
    markAllRead: UseCase<typeof markAllRead>
    unsubscribeDigest: UseCase<typeof unsubscribeWeeklyDigest>
  }
  contests: {
    listAdmin: UseCase<typeof listAdminContests>
    listPublic: UseCase<typeof listPublicContests>
    getPublic: UseCase<typeof getPublicContest>
    winnerForPhoto: UseCase<typeof getContestWinnerForPhoto>
    create: UseCase<typeof createContest>
    publish: UseCase<typeof publishContest>
    update: UseCase<typeof updateContest>
    cancel: UseCase<typeof cancelContest>
    eligibility: UseCase<typeof listEligibility>
    submitEntry: UseCase<typeof submitEntry>
    withdrawEntry: UseCase<typeof withdrawEntry>
    listEntries: UseCase<typeof listContestEntries>
    recordLikeSignal: UseCase<typeof recordContestLikeSignal>
    disqualifyEntry: UseCase<typeof disqualifyContestEntry>
  }
  donations: {
    createCheckout: UseCase<typeof createDonationCheckout>
    handleWebhook: UseCase<typeof handleDonationWebhook>
    status: UseCase<typeof getDonationStatus>
    myDonations: UseCase<typeof listMyDonations>
  }
  secrets: {
    attempt: UseCase<typeof attemptSecretStep>
    active: UseCase<typeof getActiveQuest>
    landmark: UseCase<typeof getLandmark>
    hall: UseCase<typeof getHallOfSeekers>
    withdrawHall: UseCase<typeof withdrawFromHall>
    adminList: UseCase<typeof listAdminSecretQuests>
    adminCreate: UseCase<typeof createAdminSecretQuest>
    adminAddStep: UseCase<typeof addAdminSecretStep>
    adminSetStatus: UseCase<typeof setAdminSecretQuestStatus>
    adminSetTexts: UseCase<typeof setAdminSecretQuestTexts>
  }
  achievements: {
    getMine: UseCase<typeof getMyAchievements>
    getForUser: UseCase<typeof getUserAchievements>
  }
  moderation: {
    reportContent: UseCase<typeof reportContent>
    queue: UseCase<typeof listModerationQueue>
    decide: UseCase<typeof decideModeration>
    inspect: UseCase<typeof inspectCapture>
    undo: UseCase<typeof undoDecision>
    removeLink: UseCase<typeof removeAbusiveLink>
    sanction: UseCase<typeof sanctionAccount>
    liftSuspension: UseCase<typeof liftSuspension>
    ban: UseCase<typeof banAccount>
    liftBan: UseCase<typeof liftBan>
    submitAppeal: UseCase<typeof submitAppeal>
    listPendingAppeals: UseCase<typeof listPendingAppeals>
    resolveAppeal: UseCase<typeof resolveAppeal>
  }
  feedback: {
    submitBugReport: UseCase<typeof submitBugReport>
    getStatus: UseCase<typeof getBugReportStatus>
    adminList: UseCase<typeof listAdminBugReports>
    adminMarkSpam: UseCase<typeof markBugReportSpam>
  }
  /** Site settings, cached 60 s per isolate (settings module). */
  settings: () => Promise<SiteSettings>
  /** `features.readonly` read through the request's connection (maintenance guard, US-56.3); false without a database. */
  readOnlyFlag: () => Promise<boolean>
  adminSettings: {
    get: UseCase<typeof getAdminSettings>
    update: UseCase<typeof updateAdminSetting>
  }
  identity: {
    signup: UseCase<typeof signup>
    verifyEmail: UseCase<typeof verifyEmail>
    joinWaitlist: UseCase<typeof joinWaitlist>
    signin: UseCase<typeof signin>
    signout: UseCase<typeof signout>
    resolveSession: UseCase<typeof resolveSession>
    listSessions: UseCase<typeof listSessions>
    revokeSession: UseCase<typeof revokeSession>
    revokeOtherSessions: UseCase<typeof revokeOtherSessions>
    resendVerification: UseCase<typeof resendVerification>
    forgotPassword: UseCase<typeof forgotPassword>
    resetPassword: UseCase<typeof resetPassword>
    changePassword: UseCase<typeof changePassword>
    startMfaSetup: UseCase<typeof startMfaSetup>
    verifyMfa: UseCase<typeof verifyMfa>
    challengeMfa: UseCase<typeof challengeMfa>
    reauth: UseCase<typeof reauth>
    listAuditLog: UseCase<typeof listAuditLog>
    sendBetaInvite: UseCase<typeof sendBetaInvite>
    listWaitlist: UseCase<typeof listWaitlist>
    promoteWaitlistEntry: UseCase<typeof promoteWaitlistEntry>
    searchUsers: UseCase<typeof searchUsers>
    setUserRole: UseCase<typeof setUserRole>
    resetUserMfa: UseCase<typeof resetUserMfa>
    mfaStatus: UseCase<typeof mfaStatus>
    getSocialLinks: UseCase<typeof getSocialLinks>
    setSocialLinks: UseCase<typeof setSocialLinks>
    getAccount: UseCase<typeof getAccount>
    requestDataExport: UseCase<typeof requestDataExport>
    downloadDataExport: UseCase<typeof downloadDataExport>
    publishLegalVersion: UseCase<typeof publishLegalVersion>
    getLegalStatus: UseCase<typeof getLegalStatus>
    acceptCurrentTerms: UseCase<typeof acceptCurrentTerms>
    claimNinjaLooter: UseCase<typeof claimNinjaLooter>
    requestEmailChange: UseCase<typeof requestEmailChange>
    confirmEmailChange: UseCase<typeof confirmEmailChange>
    requestDeletion: UseCase<typeof requestAccountDeletion>
    cancelDeletion: UseCase<typeof cancelAccountDeletion>
    unlinkOAuth: UseCase<typeof unlinkOAuth>
    getProfile: UseCase<typeof getProfile>
    updateProfile: UseCase<typeof updateProfile>
    changeUsername: UseCase<typeof changeUsername>
    usernameAvailability: UseCase<typeof usernameAvailability>
    startOAuth: (provider: OAuthProviderName) => ReturnType<typeof startOAuth>
    oauthCallback: UseCase<typeof oauthCallback>
    completeOAuthSignup: UseCase<typeof completeOAuthSignup>
  }
}

// TOTP secrets of local runs and previews without the secret: test accounts only
const FAKE_MFA_KEY = 'fake-providers-mfa-key-not-secret'

// Presigned URLs of local runs and previews without the S3 token: refused by R2, enough for the API tests
const FAKE_S3 = {
  accountId: '0'.repeat(32),
  bucket: 'ls-local',
  accessKeyId: 'fake',
  secretAccessKey: 'fake-not-secret',
}
// Node test server and local runs without the R2 binding (fake providers only)
const localBucket = memoryBucket()

export function createContainer({
  config,
  correlationId,
  readSettings,
  db = () => {
    throw new Error('no database in this environment')
  },
  queues = {} as QueueProducers,
  bucket,
}: {
  config: Config
  correlationId: string
  readSettings: (logger: Logger) => Promise<SiteSettings>
  /** Connection of the request, opened at the first use. */
  db?: () => Db
  queues?: QueueProducers
  /** R2 binding, absent in Node runs. */
  bucket?: R2Bucket
}): Container {
  const logger = createLogger({ correlationId })
  const clock = systemClock
  const ids = uuidV7Generator(clock)
  const fetcher = (url: string, init?: RequestInit) => fetch(url, init)
  const identityUow = () => drizzleUnitOfWork(db(), drizzleIdentityRepository, outboxRelay(db(), queues, clock), logger)
  // Q122: the colour of a comment author's name
  const commentThresholds = async () => (await readSettings(logger))['quality.thresholds']
  const ipHashKey = () =>
    config.ipHashKey ?? (config.fakeProviders ? FAKE_IP_HASH_KEY : required(undefined, 'IP_HASH_KEY_CURRENT'))
  const human = () =>
    config.fakeProviders
      ? fakeHumanVerifier
      : turnstileVerifier({
          secret: required(config.turnstileSecret, 'TURNSTILE_SECRET_KEY'),
          hostname: new URL(config.siteUrl).hostname,
          fetch: fetcher,
        })
  const inviteOnly = async () => (await readSettings(logger))['features.inviteOnly']
  const oauthProvider = (provider: OAuthProviderName) =>
    config.fakeProviders
      ? fakeOAuthProvider(required(config.fakeOAuthConsentUrl, 'NUXT_FAKE_OAUTH_CONSENT_URL'), provider)
      : provider === 'battlenet'
        ? battlenetOAuthProvider({
            clientId: required(config.battlenetClientId, 'NUXT_OAUTH_BATTLEDOTNET_CLIENT_ID'),
            clientSecret: required(config.battlenetClientSecret, 'NUXT_OAUTH_BATTLEDOTNET_CLIENT_SECRET'),
            fetch: fetcher,
          })
        : googleOAuthProvider({
            clientId: required(config.googleClientId, 'NUXT_OAUTH_GOOGLE_CLIENT_ID'),
            clientSecret: required(config.googleClientSecret, 'NUXT_OAUTH_GOOGLE_CLIENT_SECRET'),
            fetch: fetcher,
          })
  // The images of a capture that moderation hides, restores or removes (03 § Pipeline image 6)
  const captureImages = (): CaptureImages => {
    const purger = cloudflareCachePurger({ token: config.cfApiTokenPurge, zoneId: config.cfZoneId, fetch: fetcher })
    const images = { storage: storage(), purger, siteUrl: config.siteUrl }
    return {
      hide: removeImages(images),
      restore: restoreImages(images),
      remove: trashCapture(images),
      restorable: restorable(images),
    }
  }
  const mfaDeps = () => ({
    repo: drizzleIdentityRepository(db()),
    uow: identityUow(),
    box: aesGcmSecretBox(
      config.mfaKey ?? (config.fakeProviders ? FAKE_MFA_KEY : required(undefined, 'MFA_ENCRYPTION_KEY')),
    ),
    limiter: dbRateLimiter(db(), ipHashKey(), clock),
    clock,
  })
  // Private bucket; a missing token or binding only fails the uploads (Q42)
  const storage = () => {
    const { r2AccountId: accountId, r2Bucket: name, r2AccessKeyId: accessKeyId, r2SecretAccessKey: secret } = config
    const credentials =
      accountId && name && accessKeyId && secret
        ? { accountId, bucket: name, accessKeyId, secretAccessKey: secret }
        : config.fakeProviders
          ? FAKE_S3
          : undefined
    if (!bucket && !config.fakeProviders) throw new Error('R2 is not bound')
    return r2ObjectStorage({ bucket: bucket ?? localBucket, prefix: config.r2Prefix, credentials, now: clock.now })
  }
  // Registered as is with the provider (08-securite.md § 3)
  const redirectUri = (provider: OAuthProviderName) => `${config.siteUrl}/auth/${provider}/callback`

  return {
    config,
    clock,
    ids,
    logger,
    settings: () => readSettings(logger),
    readOnlyFlag: async () => {
      let database: Db
      try {
        database = db()
      } catch {
        return false // no database (local runs): nothing to protect
      }
      return readOnlyFlag(database)
    },
    adminSettings: {
      get: (cmd) => getAdminSettings({ read: () => readSettings(logger) })(cmd),
      update: (cmd) => updateAdminSetting({ repo: drizzleAdminSettingsRepository(db()), clock })(cmd),
    },
    gallery: {
      authorCaptures: (cmd) =>
        authorCaptures({
          repo: drizzleGalleryRepository(db()),
          thresholds: async () => (await readSettings(logger))['quality.thresholds'],
        })(cmd),
      followingFeed: (cmd) =>
        followingFeed({
          repo: drizzleGalleryRepository(db()),
          thresholds: async () => (await readSettings(logger))['quality.thresholds'],
        })(cmd),
      myLikedCaptures: (cmd) =>
        myLikedCaptures({
          repo: drizzleGalleryRepository(db()),
          thresholds: async () => (await readSettings(logger))['quality.thresholds'],
        })(cmd),
      leaderboard: (cmd) =>
        getLeaderboard({
          repo: drizzleLeaderboardRepository(db()),
          thresholds: async () => (await readSettings(logger))['quality.thresholds'],
        })(cmd),
      browseGrid: (cmd) =>
        browseGrid({
          repo: drizzleGalleryRepository(db()),
          gameVersions: listGameVersions({ repo: drizzleCatalogRepository(db()) }),
          zoneOf: findZone({ repo: drizzleCatalogRepository(db()) }),
          thresholds: async () => (await readSettings(logger))['quality.thresholds'],
        })(cmd),
      readSitemap: (name) =>
        readSitemap({
          repo: drizzleGalleryRepository(db()),
          store: objectSitemapStore(storage()),
          siteUrl: config.siteUrl,
        })(name),
      searchPhotos: (cmd) =>
        searchPhotos({
          repo: drizzleGalleryRepository(db()),
          gameVersions: listGameVersions({ repo: drizzleCatalogRepository(db()) }),
          zoneByName: zoneByName({ repo: drizzleCatalogRepository(db()) }),
          closestNames: closestNames({ repo: drizzleCatalogRepository(db()) }),
          popularTags: (limit) => drizzleGalleryRepository(db()).popularTags(limit),
          thresholds: async () => (await readSettings(logger))['quality.thresholds'],
        })(cmd),
      setQuestHighlight: (cmd) => setQuestHighlight({ repo: drizzleQuestHighlightRepository(db()), clock })(cmd),
      viewPhoto: (cmd) =>
        viewPhoto({
          photos: drizzleGalleryRepository(db()),
          thresholds: async () => (await readSettings(logger))['quality.thresholds'],
        })(cmd),
      relatedPhotos: (cmd) =>
        relatedPhotos({
          repo: drizzleGalleryRepository(db()),
          related: drizzleGalleryRepository(db()),
          thresholds: async () => (await readSettings(logger))['quality.thresholds'],
        })(cmd),
      viewHome: () => {
        const gallery = drizzleGalleryRepository(db())
        return viewHome({
          repo: gallery,
          photos: gallery,
          home: gallery,
          clock,
          settings: async () => {
            const s = await readSettings(logger)
            return {
              heroPhotoId: s['home.hero']?.photoId ?? null,
              editorsPick: s['home.editorsPick'],
              weekMinLikes: s['display.captureOfWeekMinLikes'],
              thresholds: s['quality.thresholds'],
              maxLuminance: MAX_HERO_LUMINANCE,
            }
          },
        })()
      },
    },
    media: {
      serveImage: (cmd) => serveImage({ repo: drizzleMediaRepository(db()), storage: storage() })(cmd),
      listMyCaptures: (cmd) => listMyCaptures({ repo: drizzleMediaRepository(db()) })(cmd),
      getMyCapture: (cmd) =>
        getMyCapture({
          repo: drizzleMediaRepository(db()),
          zoneById: zoneById({ repo: drizzleCatalogRepository(db()) }),
          tagSlugs: tagSlugs({ repo: drizzleCatalogRepository(db()) }),
        })(cmd),
      // US-07.6: the avatar versions live on the account (identity)
      requestAvatarUpload: (cmd) =>
        requestAvatarUpload({
          accounts: drizzleIdentityRepository(db()),
          storage: storage(),
          limiter: dbRateLimiter(db(), ipHashKey(), clock),
          ids,
          clock,
        })(cmd),
      completeAvatarUpload: (cmd) =>
        completeAvatarUpload({
          accounts: drizzleIdentityRepository(db()),
          uow: drizzleUnitOfWork(db(), () => ({}), outboxRelay(db(), queues, clock), logger),
          storage: storage(),
        })(cmd),
      serveAvatar: (cmd) => serveAvatar({ accounts: drizzleIdentityRepository(db()), storage: storage() })(cmd),
      editCapture: (cmd) =>
        editCapture({
          repo: drizzleMediaRepository(db()),
          zoneOf: findZone({ repo: drizzleCatalogRepository(db()) }),
          tagIdsOf: ensureTags({ repo: drizzleCatalogRepository(db()) }),
        })(cmd),
      deleteCapture: (cmd) =>
        deleteCapture({
          repo: drizzleMediaRepository(db()),
          storage: storage(),
          purger: cloudflareCachePurger({ token: config.cfApiTokenPurge, zoneId: config.cfZoneId, fetch: fetcher }),
          siteUrl: config.siteUrl,
        })(cmd),
      requestDownload: (cmd) =>
        requestDownload({
          repo: drizzleMediaRepository(db()),
          storage: storage(),
          downloads: drizzleDownloadLog(db()),
          limiter: dbRateLimiter(db(), ipHashKey(), clock),
          clock,
        })(cmd),
      requestUploadUrl: (cmd) =>
        requestUploadUrl({
          repo: drizzleMediaRepository(db()),
          storage: storage(),
          limiter: dbRateLimiter(db(), ipHashKey(), clock),
          ids,
          clock,
        })(cmd),
      completeUpload: (cmd) =>
        completeUpload({
          repo: drizzleMediaRepository(db()),
          uow: drizzleUnitOfWork(db(), drizzleMediaRepository, outboxRelay(db(), queues, clock), logger),
          storage: storage(),
          gameVersions: listGameVersions({ repo: drizzleCatalogRepository(db()) }),
          zoneOf: findZone({ repo: drizzleCatalogRepository(db()) }),
          tagIdsOf: ensureTags({ repo: drizzleCatalogRepository(db()) }),
          clock,
        })(cmd),
    },
    social: {
      likePhoto: (cmd) =>
        likePhoto({
          uow: drizzleUnitOfWork(db(), drizzleLikesRepository, outboxRelay(db(), queues, clock), logger),
          limiter: dbRateLimiter(db(), ipHashKey(), clock),
          thresholds: async () => (await readSettings(logger))['quality.thresholds'],
        })(cmd),
      viewLike: (cmd) => viewLike({ repo: drizzleLikesRepository(db()) })(cmd),
      followUser: (cmd) =>
        followUser({
          uow: drizzleUnitOfWork(db(), drizzleFollowsRepository, outboxRelay(db(), queues, clock), logger),
        })(cmd),
      unfollowUser: (cmd) => unfollowUser({ repo: drizzleFollowsRepository(db()) })(cmd),
      getFollowState: (cmd) => getFollowState({ repo: drizzleFollowsRepository(db()) })(cmd),
      suggestedPhotographers: (cmd) => suggestedPhotographers({ repo: drizzleFollowsRepository(db()) })(cmd),
      listMyCollections: (cmd) => listMyCollections({ repo: drizzleCollectionsRepository(db()) })(cmd),
      listUserCollections: (cmd) => listUserCollections({ repo: drizzleCollectionsRepository(db()) })(cmd),
      createCollection: (cmd) => createCollection({ repo: drizzleCollectionsRepository(db()) })(cmd),
      getCollection: (cmd) =>
        getCollection({
          repo: drizzleCollectionsRepository(db()),
          thresholds: async () => (await readSettings(logger))['quality.thresholds'],
        })(cmd),
      updateCollection: (cmd) => updateCollection({ repo: drizzleCollectionsRepository(db()) })(cmd),
      deleteCollection: (cmd) => deleteCollection({ repo: drizzleCollectionsRepository(db()) })(cmd),
      addPhotoToCollection: (cmd) => addPhotoToCollection({ repo: drizzleCollectionsRepository(db()) })(cmd),
      removePhotoFromCollection: (cmd) => removePhotoFromCollection({ repo: drizzleCollectionsRepository(db()) })(cmd),
      unlikePhoto: (cmd) =>
        unlikePhoto({
          uow: drizzleUnitOfWork(db(), drizzleLikesRepository, outboxRelay(db(), queues, clock), logger),
        })(cmd),
      listComments: (cmd) =>
        listComments({ repo: drizzleCommentsRepository(db()), thresholds: commentThresholds })(cmd),
      postComment: (cmd) =>
        postComment({
          repo: drizzleCommentsRepository(db()),
          uow: drizzleUnitOfWork(db(), drizzleCommentsRepository, outboxRelay(db(), queues, clock), logger),
          limiter: dbRateLimiter(db(), ipHashKey(), clock),
          human: (token, ip) => human().verify(token, ip, 'comment'),
          clock,
          thresholds: commentThresholds,
        })(cmd),
      editComment: (cmd) => editComment({ repo: drizzleCommentsRepository(db()), clock })(cmd),
      deleteComment: (cmd) => deleteComment({ repo: drizzleCommentsRepository(db()), clock })(cmd),
      likeComment: (cmd) =>
        likeComment({
          uow: drizzleUnitOfWork(db(), drizzleCommentsRepository, outboxRelay(db(), queues, clock), logger),
          limiter: dbRateLimiter(db(), ipHashKey(), clock),
        })(cmd),
    },
    notifications: {
      list: (cmd) =>
        listNotifications({
          repo: drizzleNotificationsRepository(db()),
          usernames: (ids) => drizzleIdentityRepository(db()).usernames(ids),
          titles: (ids) => drizzleMediaRepository(db()).titles(ids),
        })(cmd),
      unreadCount: (cmd) => unreadCount({ repo: drizzleNotificationsRepository(db()) })(cmd),
      markRead: (cmd) => markRead({ repo: drizzleNotificationsRepository(db()), clock })(cmd),
      markAllRead: (cmd) => markAllRead({ repo: drizzleNotificationsRepository(db()), clock })(cmd),
      unsubscribeDigest: (cmd) =>
        unsubscribeWeeklyDigest({
          repo: drizzleDigestRepository(db()),
          secret: ipHashKey(),
        })(cmd),
    },
    contests: {
      listAdmin: (cmd) => listAdminContests({ repo: drizzleContestsRepository(db()) })(cmd),
      listPublic: () => listPublicContests({ repo: drizzleContestsRepository(db()) })(),
      getPublic: (q) => getPublicContest({ repo: drizzleContestsRepository(db()) })(q),
      winnerForPhoto: (q) => getContestWinnerForPhoto({ repo: drizzleContestsRepository(db()) })(q),
      create: (cmd) => createContest({ repo: drizzleContestsRepository(db()) })(cmd),
      publish: (cmd) => publishContest({ repo: drizzleContestsRepository(db()) })(cmd),
      update: (cmd) => updateContest({ repo: drizzleContestsRepository(db()) })(cmd),
      cancel: (cmd) =>
        cancelContest({
          uow: drizzleUnitOfWork(db(), drizzleContestsRepository, outboxRelay(db(), queues, clock), logger),
          clock,
        })(cmd),
      eligibility: (q) => listEligibility({ repo: drizzleContestEntriesRepository(db()), clock })(q),
      submitEntry: (cmd) => submitEntry({ repo: drizzleContestEntriesRepository(db()), clock })(cmd),
      withdrawEntry: (cmd) => withdrawEntry({ repo: drizzleContestEntriesRepository(db()) })(cmd),
      listEntries: (q) => listContestEntries({ repo: drizzleContestEntriesRepository(db()) })(q),
      recordLikeSignal: (cmd) =>
        recordContestLikeSignal({
          repo: drizzleContestScoringRepository(db()),
          contestIpKey: config.contestIpKey ?? ipHashKey(),
          enabled: async () => (await readSettings(logger))['features.contests'],
        })(cmd),
      disqualifyEntry: (cmd) =>
        disqualifyContestEntry({
          uow: drizzleUnitOfWork(db(), drizzleContestScoringRepository, outboxRelay(db(), queues, clock), logger),
          clock,
        })(cmd),
    },
    secrets: {
      attempt: (cmd) =>
        attemptSecretStep({
          repo: drizzleSecretsRepository(db()),
          limiter: dbRateLimiter(db(), ipHashKey(), clock),
          clock,
          secretKey: ipHashKey(),
          enabled: async () => (await readSettings(logger))['features.secrets'],
        })(cmd),
      active: () =>
        getActiveQuest({
          repo: drizzleSecretsRepository(db()),
          enabled: async () => (await readSettings(logger))['features.secrets'],
        })(),
      landmark: () => getLandmark({ readName: async () => (await readSettings(logger))['secrets.landmark'] })(),
      hall: (q) =>
        getHallOfSeekers({
          repo: drizzleSecretsRepository(db()),
          enabled: async () => (await readSettings(logger))['features.secrets'],
        })(q),
      withdrawHall: (cmd) =>
        withdrawFromHall({
          repo: drizzleSecretsRepository(db()),
          enabled: async () => (await readSettings(logger))['features.secrets'],
        })(cmd),
      adminList: (cmd) => listAdminSecretQuests({ repo: drizzleAdminSecretsRepository(db()) })(cmd),
      adminCreate: (cmd) => createAdminSecretQuest({ repo: drizzleAdminSecretsRepository(db()) })(cmd),
      adminAddStep: (cmd) =>
        addAdminSecretStep({ repo: drizzleAdminSecretsRepository(db()), secretKey: ipHashKey() })(cmd),
      adminSetStatus: (cmd) => setAdminSecretQuestStatus({ repo: drizzleAdminSecretsRepository(db()) })(cmd),
      adminSetTexts: (cmd) => setAdminSecretQuestTexts({ repo: drizzleAdminSecretsRepository(db()) })(cmd),
    },
    achievements: {
      getMine: (q) =>
        getMyAchievements({
          repo: drizzleAchievementsRepository(db()),
          enabled: async () => (await readSettings(logger))['features.achievements'],
        })(q),
      getForUser: (q) =>
        getUserAchievements({
          repo: drizzleAchievementsRepository(db()),
          enabled: async () => (await readSettings(logger))['features.achievements'],
        })(q),
    },
    donations: {
      createCheckout: (cmd) =>
        createDonationCheckout({
          repo: drizzleDonationsRepository(db()),
          provider: fakeDonationProvider(),
          ids,
          siteUrl: config.siteUrl,
        })(cmd),
      handleWebhook: (cmd) =>
        handleDonationWebhook({
          repo: drizzleDonationsRepository(db()),
          mailer: config.fakeProviders
            ? fakeMailer(logger)
            : resendMailer({
                apiKey: required(config.resendApiKey, 'RESEND_API_KEY'),
                from: EMAIL_FROM,
                siteUrl: config.siteUrl,
                fetch: fetcher,
              }),
          clock,
          webhookSecret: ipHashKey(),
        })(cmd),
      status: (q) => getDonationStatus({ repo: drizzleDonationsRepository(db()) })(q),
      myDonations: (q) => listMyDonations({ repo: drizzleDonationsRepository(db()) })(q),
    },
    moderation: {
      reportContent: (cmd) =>
        reportContent({
          uow: drizzleUnitOfWork(db(), drizzleReportsRepository, outboxRelay(db(), queues, clock), logger),
          limiter: dbRateLimiter(db(), ipHashKey(), clock),
          clock,
          reportsToHide: async () => (await readSettings(logger))['moderation.reportsToHide'],
          images: captureImages(),
        })(cmd),
      queue: (cmd) => listModerationQueue({ repo: drizzleModerationQueue(db()) })(cmd),
      decide: (cmd) =>
        decideModeration({
          uow: drizzleUnitOfWork(db(), drizzleModerationQueue, outboxRelay(db(), queues, clock), logger),
          images: captureImages(),
          clock,
        })(cmd),
      inspect: (cmd) => inspectCapture({ repo: drizzleModerationQueue(db()) })(cmd),
      sanction: (cmd) =>
        sanctionAccount({
          uow: drizzleUnitOfWork(db(), drizzleModerationQueue, outboxRelay(db(), queues, clock), logger),
          clock,
        })(cmd),
      liftSuspension: (cmd) =>
        liftSuspension({
          uow: drizzleUnitOfWork(db(), drizzleModerationQueue, outboxRelay(db(), queues, clock), logger),
          clock,
        })(cmd),
      ban: (cmd) =>
        banAccount({
          uow: drizzleUnitOfWork(db(), drizzleModerationQueue, outboxRelay(db(), queues, clock), logger),
          clock,
          fingerprint: hmacFingerprint(ipHashKey()),
        })(cmd),
      liftBan: (cmd) =>
        liftBan({
          uow: drizzleUnitOfWork(db(), drizzleModerationQueue, outboxRelay(db(), queues, clock), logger),
          clock,
        })(cmd),
      removeLink: (cmd) =>
        removeAbusiveLink({
          uow: drizzleUnitOfWork(db(), drizzleModerationQueue, outboxRelay(db(), queues, clock), logger),
        })(cmd),
      undo: (cmd) =>
        undoDecision({
          uow: drizzleUnitOfWork(db(), drizzleModerationQueue, outboxRelay(db(), queues, clock), logger),
          images: captureImages(),
          clock,
        })(cmd),
      submitAppeal: (cmd) => submitAppeal({ repo: drizzleAppealsRepository(db()), clock })(cmd),
      listPendingAppeals: (cmd) => listPendingAppeals({ repo: drizzleAppealsRepository(db()) })(cmd),
      resolveAppeal: (cmd) =>
        resolveAppeal({
          uow: drizzleUnitOfWork(db(), drizzleAppealsRepository, outboxRelay(db(), queues, clock), logger),
          clock,
        })(cmd),
    },
    catalog: {
      listGameVersions: () => listGameVersions({ repo: drizzleCatalogRepository(db()) })(),
      suggestTags: (cmd) => suggestTags({ repo: drizzleCatalogRepository(db()) })(cmd),
      suggestZones: (cmd) => suggestZones({ repo: drizzleCatalogRepository(db()) })(cmd),
      listZones: () => listZones({ repo: drizzleCatalogRepository(db()) })(),
      adminListVersions: (cmd) => listAllGameVersions({ repo: drizzleAdminCatalogRepository(db()) })(cmd),
      adminCreateVersion: (cmd) => createGameVersion({ repo: drizzleAdminCatalogRepository(db()) })(cmd),
      adminUpdateVersion: (cmd) => updateGameVersion({ repo: drizzleAdminCatalogRepository(db()) })(cmd),
      adminDeleteVersion: (cmd) => deleteGameVersion({ repo: drizzleAdminCatalogRepository(db()) })(cmd),
      adminListCustomZones: (cmd) => listCustomZones({ repo: drizzleAdminCatalogRepository(db()) })(cmd),
      adminMergeZone: (cmd) => mergeCustomZone({ repo: drizzleAdminCatalogRepository(db()) })(cmd),
      adminCreateZone: (cmd) => createZone({ repo: drizzleAdminCatalogRepository(db()) })(cmd),
    },
    feedback: {
      submitBugReport: (cmd) =>
        submitBugReport({
          repo: drizzleBugReportRepository(db()),
          uow: drizzleUnitOfWork(db(), drizzleBugReportRepository, outboxRelay(db(), queues, clock), logger),
          limiter: dbRateLimiter(db(), ipHashKey(), clock),
          human: (token, ip) => human().verify(token, ip, 'bug_report'),
          storage: storage(),
          hmac: hmacFingerprint(ipHashKey()),
          ids,
          clock,
        })(cmd),
      getStatus: (cmd) =>
        getBugReportStatus({
          repo: drizzleBugReportRepository(db()),
          limiter: dbRateLimiter(db(), ipHashKey(), clock),
          hmac: hmacFingerprint(ipHashKey()),
          clock,
        })(cmd),
      adminList: (cmd) => listAdminBugReports({ repo: drizzleBugReportRepository(db()) })(cmd),
      adminMarkSpam: (cmd) => markBugReportSpam({ repo: drizzleBugReportRepository(db()), clock })(cmd),
    },
    identity: {
      signup: (cmd) =>
        signup({
          uow: identityUow(),
          hasher: argon2idHasher(),
          breaches: hibpBreachChecker({ fetch: fetcher, logger }),
          human: human(),
          limiter: dbRateLimiter(db(), ipHashKey(), clock),
          ids,
          clock,
          inviteOnly,
          fingerprint: hmacFingerprint(ipHashKey()),
        })(cmd),
      verifyEmail: (cmd) => verifyEmail({ uow: identityUow(), clock })(cmd),
      joinWaitlist: (cmd) =>
        joinWaitlist({
          repo: drizzleIdentityRepository(db()),
          human: human(),
          limiter: dbRateLimiter(db(), ipHashKey(), clock),
          ids,
          inviteOnly,
        })(cmd),
      signin: (cmd) =>
        signin({
          repo: drizzleIdentityRepository(db()),
          uow: identityUow(),
          hasher: argon2idHasher(),
          human: human(),
          limiter: dbRateLimiter(db(), ipHashKey(), clock),
          clock,
          ids,
        })(cmd),
      signout: (cmd) => signout({ repo: drizzleIdentityRepository(db()), clock })(cmd),
      // Read through Hyperdrive without cache (ADR-016): a revoked session is refused at once
      resolveSession: (cmd) => resolveSession({ repo: drizzleIdentityRepository(db()), clock })(cmd),
      listSessions: (cmd) => listSessions({ repo: drizzleIdentityRepository(db()), clock })(cmd),
      revokeSession: (cmd) => revokeSession({ repo: drizzleIdentityRepository(db()), clock })(cmd),
      revokeOtherSessions: (cmd) => revokeOtherSessions({ repo: drizzleIdentityRepository(db()), clock })(cmd),
      getProfile: (cmd) => getProfile({ repo: drizzleIdentityRepository(db()), clock })(cmd),
      updateProfile: (cmd) => updateProfile({ repo: drizzleIdentityRepository(db()), clock })(cmd),
      changeUsername: (cmd) => changeUsername({ uow: identityUow(), clock })(cmd),
      usernameAvailability: (cmd) => usernameAvailability({ repo: drizzleIdentityRepository(db()), clock })(cmd),
      resendVerification: (cmd) =>
        resendVerification({ uow: identityUow(), human: human(), limiter: dbRateLimiter(db(), ipHashKey(), clock) })(
          cmd,
        ),
      forgotPassword: (cmd) =>
        forgotPassword({
          repo: drizzleIdentityRepository(db()),
          uow: identityUow(),
          human: human(),
          limiter: dbRateLimiter(db(), ipHashKey(), clock),
        })(cmd),
      resetPassword: (cmd) =>
        resetPassword({
          uow: identityUow(),
          hasher: argon2idHasher(),
          breaches: hibpBreachChecker({ fetch: fetcher, logger }),
          clock,
        })(cmd),
      changePassword: (cmd) =>
        changePassword({
          repo: drizzleIdentityRepository(db()),
          uow: identityUow(),
          hasher: argon2idHasher(),
          breaches: hibpBreachChecker({ fetch: fetcher, logger }),
          limiter: dbRateLimiter(db(), ipHashKey(), clock),
          clock,
        })(cmd),
      startMfaSetup: (cmd) => startMfaSetup(mfaDeps())(cmd),
      verifyMfa: (cmd) => verifyMfa(mfaDeps())(cmd),
      challengeMfa: (cmd) => challengeMfa(mfaDeps())(cmd),
      reauth: (cmd) => reauth({ ...mfaDeps(), hasher: argon2idHasher() })(cmd),
      listAuditLog: (cmd) => listAuditLog({ reader: drizzleAuditReader(db()) })(cmd),
      sendBetaInvite: (cmd) =>
        sendBetaInvite({
          repo: drizzleAdminInvitesRepository(db()),
          mailer: config.fakeProviders
            ? fakeMailer(logger)
            : resendMailer({
                apiKey: required(config.resendApiKey, 'RESEND_API_KEY'),
                from: EMAIL_FROM,
                siteUrl: config.siteUrl,
                fetch: fetcher,
              }),
          clock,
          ids,
          hmac: hmacFingerprint(ipHashKey()),
          siteUrl: config.siteUrl,
        })(cmd),
      requestDataExport: (cmd) =>
        requestDataExport({
          repo: drizzleDataExportRepository(db()),
          mailer: config.fakeProviders
            ? fakeMailer(logger)
            : resendMailer({
                apiKey: required(config.resendApiKey, 'RESEND_API_KEY'),
                from: EMAIL_FROM,
                siteUrl: config.siteUrl,
                fetch: fetcher,
              }),
          clock,
          secret: ipHashKey(),
          siteUrl: config.siteUrl,
        })(cmd),
      downloadDataExport: (q) =>
        downloadDataExport({
          repo: drizzleDataExportRepository(db()),
          clock,
          secret: ipHashKey(),
        })(q),
      publishLegalVersion: (cmd) =>
        publishLegalVersion({
          uow: drizzleUnitOfWork(db(), drizzleLegalVersionsRepository, outboxRelay(db(), queues, clock), logger),
          clock,
        })(cmd),
      getLegalStatus: () => getLegalStatus({ repo: drizzleLegalVersionsRepository(db()), clock })(),
      acceptCurrentTerms: (cmd) => acceptCurrentTerms({ repo: drizzleLegalVersionsRepository(db()), clock })(cmd),
      claimNinjaLooter: (cmd) => claimNinjaLooter({ repo: drizzleBadgesRepository(db()) })(cmd),
      listWaitlist: (cmd) => listWaitlist({ repo: drizzleAdminInvitesRepository(db()) })(cmd),
      promoteWaitlistEntry: (cmd) =>
        promoteWaitlistEntry({
          repo: drizzleAdminInvitesRepository(db()),
          mailer: config.fakeProviders
            ? fakeMailer(logger)
            : resendMailer({
                apiKey: required(config.resendApiKey, 'RESEND_API_KEY'),
                from: EMAIL_FROM,
                siteUrl: config.siteUrl,
                fetch: fetcher,
              }),
          clock,
          ids,
          hmac: hmacFingerprint(ipHashKey()),
          siteUrl: config.siteUrl,
        })(cmd),
      searchUsers: (cmd) => searchUsers({ repo: drizzleIdentityRepository(db()) })(cmd),
      setUserRole: (cmd) => setUserRole({ repo: drizzleIdentityRepository(db()), uow: identityUow(), clock })(cmd),
      resetUserMfa: (cmd) => resetUserMfa({ repo: drizzleIdentityRepository(db()), uow: identityUow(), clock })(cmd),
      mfaStatus: (cmd) => mfaStatus({ repo: drizzleIdentityRepository(db()) })(cmd),
      getSocialLinks: (cmd) => getSocialLinks({ repo: drizzleIdentityRepository(db()) })(cmd),
      setSocialLinks: (cmd) =>
        setSocialLinks({ uow: identityUow(), limiter: dbRateLimiter(db(), ipHashKey(), clock) })(cmd),
      getAccount: (cmd) => getAccount({ repo: drizzleIdentityRepository(db()) })(cmd),
      requestEmailChange: (cmd) =>
        requestEmailChange({
          repo: drizzleIdentityRepository(db()),
          uow: identityUow(),
          hasher: argon2idHasher(),
          limiter: dbRateLimiter(db(), ipHashKey(), clock),
        })(cmd),
      confirmEmailChange: (cmd) => confirmEmailChange({ uow: identityUow(), clock })(cmd),
      requestDeletion: (cmd) => requestAccountDeletion({ uow: identityUow(), clock })(cmd),
      cancelDeletion: (cmd) => cancelAccountDeletion({ uow: identityUow(), clock })(cmd),
      unlinkOAuth: (cmd) => unlinkOAuth({ uow: identityUow(), clock })(cmd),
      startOAuth: (provider) => startOAuth(oauthProvider(provider), redirectUri(provider)),
      oauthCallback: (cmd) =>
        oauthCallback({
          repo: drizzleIdentityRepository(db()),
          provider: oauthProvider(cmd.provider),
          clock,
          logger,
          redirectUri: redirectUri(cmd.provider),
        })(cmd),
      completeOAuthSignup: (cmd) =>
        completeOAuthSignup({
          uow: identityUow(),
          limiter: dbRateLimiter(db(), ipHashKey(), clock),
          ids,
          clock,
          inviteOnly,
          fingerprint: hmacFingerprint(ipHashKey()),
        })(cmd),
    },
  }
}
