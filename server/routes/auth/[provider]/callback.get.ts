import { OAuthCallbackQuery, OAuthProviderParams } from '../../../../shared/contracts/auth'
import { getContext, oauthFlow, oauthFlowOf, sessionIdOf, startCookieSession } from '../../../platform/auth-context'

// Return from the provider (US-02.1–5). The state is used once: it leaves the cookie whatever the outcome, so a
// replayed callback gets 400. Refusal or provider error: back to the sign-in with a message (US-02.5).
export default defineEventHandler(async (event) => {
  const { provider } = await getValidatedRouterParams(event, OAuthProviderParams.parse)
  const query = await getValidatedQuery(event, OAuthCallbackQuery.parse)
  const { state, verifier, locale, invite, reauth } = await oauthFlowOf(event)
  // A reauthentication needs the member of the current session; without one, it fails like a refused consent
  const reauthUserId = reauth ? ((await getContext(event)).actor?.id ?? '') : undefined
  const result = await event.context.container.identity.oauthCallback({
    provider,
    state: query.state,
    code: query.code,
    expected: state && verifier ? { state, verifier } : undefined,
    userAgent: getHeader(event, 'user-agent'),
    previousSessionId: await sessionIdOf(event),
    reauthUserId,
  })
  const flow = await oauthFlow(event)
  const home = locale === 'fr' ? '/fr' : ''
  if (reauth) {
    await flow.clear()
    const outcome = result.ok ? 'ok' : 'failed'
    if (reauth === 'linked') return sendRedirect(event, `${home}/settings?linked=${outcome}#linked-accounts`)
    return sendRedirect(event, `${home}/settings?reauth=${outcome}#delete-account`)
  }
  if (!result.ok) {
    await flow.clear()
    if (result.error.kind === 'oauth_failed') return sendRedirect(event, `${home}/signin?oauth=failed`)
    // the only other refusal: a missing, different or used state (US-02.4); Nuxt's error page, not the API format
    throw createError({ statusCode: 400, statusMessage: 'Invalid OAuth state' })
  }
  if (result.value.kind === 'pending') {
    await flow.update({ state: undefined, verifier: undefined, pending: result.value.pending, locale, invite })
    return sendRedirect(event, `${home}/oauth/complete`)
  }
  await flow.clear()
  if (result.value.kind === 'signed_in') await startCookieSession(event, result.value.sessionId)
  return sendRedirect(event, home || '/')
})
