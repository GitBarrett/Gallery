import { VerifyEmailBody } from '../../../../shared/contracts/auth'
import { orThrow } from '../../../modules/identity'

// Cancel link of an account deletion (US-09.4), open to visitors: the token designates the account, once.
export default defineEventHandler(async (event) => {
  const body = await readValidatedBody(event, VerifyEmailBody.parse)
  orThrow(await event.context.container.identity.cancelDeletion(body))
  return sendNoContent(event)
})
