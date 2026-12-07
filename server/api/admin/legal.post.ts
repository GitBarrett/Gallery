import { z } from '../../../shared/contracts/zod'
import { orThrow } from '../../modules/identity'
import { requireContext } from '../../platform/auth-context'

const Body = z.strictObject({
  version: z.string().trim().min(1).max(32),
  summaryEn: z.string().trim().min(5).max(1000),
  summaryFr: z.string().trim().min(5).max(1000),
  effectiveAt: z.iso.datetime(),
})

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const body = await readValidatedBody(event, Body.parse)
  const created = orThrow(await container.identity.publishLegalVersion({ actor, ...body }))
  setResponseStatus(event, 201)
  return { ...created, effectiveAt: created.effectiveAt.toISOString() }
})
