import type { WaitlistListResponse } from '../../../../shared/contracts/admin'
import { orThrow, type WaitlistRow } from '../../../modules/identity'
import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event): Promise<WaitlistListResponse> => {
  const { container, actor } = await requireContext(event)
  const entries: WaitlistRow[] = orThrow(await container.identity.listWaitlist({ actor }))
  return { entries: entries.map((e) => ({ ...e, createdAt: e.createdAt.toISOString() })) }
})
