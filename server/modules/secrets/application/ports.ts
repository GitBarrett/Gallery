export interface StoredSecretQuest {
  id: string
  slug: string
  titleEn: string
  titleFr: string
  introEn: string | null
  introFr: string | null
  objectNameEn: string | null
  objectNameFr: string | null
  badgeKey: string
  status: 'draft' | 'active' | 'closed'
}

export interface StoredSecretStep {
  id: string
  questId: string
  stepOrder: number
  requiredContext: string | null
  answerHmac: string
  clueEn: string
  clueFr: string
}

export interface SecretsRepository {
  findQuestBySlug(slug: string): Promise<StoredSecretQuest | null>
  findActiveQuest(): Promise<StoredSecretQuest | null>
  listSteps(questId: string): Promise<StoredSecretStep[]>
  getUserStep(questId: string, userId: string): Promise<{ currentStep: number; completedAt: Date | null } | null>
  advanceProgress(input: {
    questId: string
    userId: string
    nextStep: number
    completedAt: Date | null
    badgeKey: string | null
  }): Promise<void>
  listHall(questId: string, limit: number): Promise<Array<{ username: string; completedAt: Date }>>
  hideFromHall(questId: string, userId: string): Promise<void>
}
