import type { BugReportResponse } from '../../../shared/contracts/feedback'
import { orThrow, parseBugReportJson, parseBugReportMultipart } from '../../modules/feedback'
import { getContext } from '../../platform/auth-context'

// Bug report submission (US-60, T-54a): public route (`getContext`); visitors restricted to `cant_sign_in`.
export default defineEventHandler(async (event): Promise<BugReportResponse> => {
  const { container, actor } = await getContext(event)
  const contentType = getHeader(event, 'content-type')?.toLowerCase() ?? ''
  const { fields, screenshot } = contentType.includes('multipart/form-data')
    ? parseBugReportMultipart(await readMultipartFormData(event))
    : parseBugReportJson(await readBody(event).catch(() => undefined))
  const result = orThrow(
    await container.feedback.submitBugReport({
      actor,
      ip: getHeader(event, 'cf-connecting-ip'),
      userAgent: getHeader(event, 'user-agent'),
      ...fields,
      screenshot,
    }),
  )
  setResponseStatus(event, 201)
  return { reference: result.reference }
})
