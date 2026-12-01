import type { AdminSettingsResponse } from '../../../../shared/contracts/admin'
import { settingsOrThrow } from '../../../modules/settings'
import { requireContext } from '../../../platform/auth-context'

export default defineEventHandler(async (event): Promise<AdminSettingsResponse> => {
  const { container, actor } = await requireContext(event)
  const settings = settingsOrThrow(await container.adminSettings.get({ actor }))
  return { settings: settings as unknown as Record<string, unknown> }
})
