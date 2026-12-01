import type { BugReportStatusResponse } from '../../../shared/contracts/feedback'
import { getContext } from '../../platform/auth-context'

// Bug report eligibility & remaining hourly quota (US-60.2, US-60.3, US-60.8).
export default defineEventHandler(async (event): Promise<BugReportStatusResponse> => {
  const { container, actor } = await getContext(event)
  return container.feedback.getStatus({
    actor,
    ip: getHeader(event, 'cf-connecting-ip'),
  })
})
