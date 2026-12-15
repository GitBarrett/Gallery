import { PhotoParams, SetQuestHighlightBody } from '../../../../../shared/contracts/photos'
import { requireContext } from '../../../../platform/auth-context'
import { orThrowQuestHighlight } from '../../../../modules/gallery'

// The admin marks a word of a capture caption as a quest word, or clears it (US-81.9, T-74c). Audited.
export default defineEventHandler(async (event): Promise<{ ok: true }> => {
  const { container, actor } = await requireContext(event)
  const { id } = await getValidatedRouterParams(event, PhotoParams.parse)
  const body = await readValidatedBody(event, SetQuestHighlightBody.parse)
  orThrowQuestHighlight(await container.gallery.setQuestHighlight({ actor, photoId: id, highlight: body.highlight }))
  return { ok: true }
})
