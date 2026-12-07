// notifications module (03-architecture.md § Modules): creation, likes grouping, preferences, retention.
export { notify, purgeNotifications, type NotificationEvent } from './application/notify'
export type { DigestCandidate, DigestRepository, NewNotification, NotificationsRepository } from './application/ports'
export {
  drizzleDigestRepository,
  drizzleNotificationsRepository,
} from './infrastructure/drizzle-notifications-repository'
export { sendWeeklyDigests, unsubscribeWeeklyDigest } from './application/weekly-digest'
export { notificationsConsumer } from './interface/notifications-consumer'
export {
  listNotifications,
  markAllRead,
  markRead,
  QUEST_LOG_SIZE,
  unreadCount,
  type NotificationView,
} from './application/read-notifications'
