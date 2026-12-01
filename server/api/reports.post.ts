import { setResponseStatus } from 'h3'
import { ReportBody } from '../../shared/contracts/reports'
import { moderationOrThrow } from '../modules/moderation'
import { requireContext } from '../platform/auth-context'

// Report of a capture, comment or profile (US-51; 08-securite.md annexe B): verified, not sanctioned, not one's own;
// 204 also for a repeated report (US-51.3), whether the content is now hidden is not told.
export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const body = await readValidatedBody(event, ReportBody.parse)
  moderationOrThrow(await container.moderation.reportContent({ actor, ...body }))
  setResponseStatus(event, 204)
})
