import { setResponseStatus } from 'h3'
import { UpdateSettingBody } from '../../../../shared/contracts/admin'
import { settingsOrThrow } from '../../../modules/settings'
import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event) => {
  const { container, actor } = await requireContext(event)
  const body = await readValidatedBody(event, UpdateSettingBody.parse)
  settingsOrThrow(await container.adminSettings.update({ actor, ...body }))
  setResponseStatus(event, 204)
})
