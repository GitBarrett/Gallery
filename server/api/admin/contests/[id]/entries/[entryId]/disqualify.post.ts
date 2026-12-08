import { z } from '../../../../../../../shared/contracts/zod'
import { CancelContestBody } from '../../../../../../../shared/contracts/contests'
import { orThrow } from '../../../../../../modules/contests'
import { requireContext } from '../../../../../../platform/auth-context'

const Params = z.strictObject({ id: z.uuid(), entryId: z.uuid() })

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const { id, entryId } = await getValidatedRouterParams(event, Params.parse)
  const { reason } = await readValidatedBody(event, CancelContestBody.parse)
  orThrow(await container.contests.disqualifyEntry({ actor, contestId: id, entryId, reason }))
  return { ok: true }
})
