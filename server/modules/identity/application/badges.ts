export interface BadgesRepository {
  awardOnce(userId: string, badgeKey: string): Promise<void>
}

export const claimKonami =
  (deps: { repo: BadgesRepository }) =>
  async (cmd: { userId: string }): Promise<{ badge: 'konami' }> => {
    await deps.repo.awardOnce(cmd.userId, 'konami')
    return { badge: 'konami' }
  }

export const claimNinjaLooter =
  (deps: { repo: BadgesRepository }) =>
  async (cmd: { userId: string }): Promise<{ badge: 'ninja_looter' }> => {
    await deps.repo.awardOnce(cmd.userId, 'ninja_looter')
    return { badge: 'ninja_looter' }
  }
