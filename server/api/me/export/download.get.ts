import { z } from '../../../../shared/contracts/zod'
import { orThrow } from '../../../modules/identity'

const Query = z.strictObject({ token: z.string().min(1).max(512) })

export default defineEventHandler(async (event) => {
  const { token } = Query.parse(getQuery(event))
  const bundle = orThrow(await event.context.container.identity.downloadDataExport({ token }))
  setHeader(event, 'content-disposition', 'attachment; filename="legendary-shots-export.json"')
  return bundle
})
