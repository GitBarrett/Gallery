import { setResponseStatus } from 'h3'
import { AdminBugReportParams } from '../../../../../shared/contracts/feedback'
import { adminOrThrow } from '../../../../modules/feedback'
import { requireContext } from '../../../../platform/auth-context'

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const { id } = await getValidatedRouterParams(event, AdminBugReportParams.parse)
  adminOrThrow(await container.feedback.adminMarkSpam({ actor, id }))
  setResponseStatus(event, 204)
})
