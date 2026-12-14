// secrets module (03-architecture.md § Modules, US-81, v1.x, T-73 behind features.secrets).
export type { SecretsRepository, StoredSecretQuest, StoredSecretStep } from './application/ports'
export {
  attemptSecretStep,
  getActiveQuest,
  getLandmark,
  getHallOfSeekers,
  HALL_LIMIT,
  SECRETS_PER_DAY,
  SECRETS_PER_MIN,
  withdrawFromHall,
  type SecretsError,
} from './application/secrets'
export {
  addAdminSecretStep,
  createAdminSecretQuest,
  listAdminSecretQuests,
  setAdminSecretQuestStatus,
  setAdminSecretQuestTexts,
  type AdminSecretsError,
  type AdminSecretsRepository,
} from './application/admin-secrets'
export { drizzleAdminSecretsRepository, drizzleSecretsRepository } from './infrastructure/drizzle-secrets-repository'
export { orThrow } from './interface/secrets-http'
