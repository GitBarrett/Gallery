// Staff MFA gate (US-55.2): redirects signed-in staff with pending TOTP setup or challenge to /mfa/setup or /mfa/challenge.
export default defineNuxtRouteMiddleware(async (to) => {
  const { me } = await useMe()
  if (!me.value) return
  const localePath = useLocalePath()
  if (me.value.mfaStatus === 'setup') {
    const setupPath = localePath('/mfa/setup')
    if (to.path !== setupPath) {
      return navigateTo({ path: setupPath, query: to.fullPath === '/' ? {} : { redirect: to.fullPath } })
    }
  } else if (me.value.mfaStatus === 'challenge') {
    const challengePath = localePath('/mfa/challenge')
    if (to.path !== challengePath) {
      return navigateTo({ path: challengePath, query: to.fullPath === '/' ? {} : { redirect: to.fullPath } })
    }
  }
})
