// Pure rules of the easter eggs: the AFK mode (US-80.5). The search commands are in konami.ts (US-80.3).
export const AFK_IDLE_MS = 5 * 60_000

/** True once the last interaction is at least AFK_IDLE_MS old (US-80.5). */
export function isIdle(lastActivityAt: number, now: number): boolean {
  return now - lastActivityAt >= AFK_IDLE_MS
}

/** The tab title while AFK: prefixed « <AFK> », unchanged otherwise (US-80.5). */
export function withAfkPrefix(title: string, afk: boolean): string {
  return afk ? `<AFK> ${title}` : title
}
