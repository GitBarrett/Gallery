import type { RouteLocationNormalizedLoaded } from 'vue-router'

/** The route's pattern, never its URL: no username, capture id or search query leaves (US-72.1, 08-securite.md). */
export const routePattern = (route: Pick<RouteLocationNormalizedLoaded, 'matched'>) =>
  (route.matched.at(-1)?.path ?? '/').replace(/:(\w+)(\([^)]*\))?[*+?]?/g, '[$1]')

// Page views for the PostHog funnels (T-57af): sent like every event, after analytics consent only (US-72.2)
export default defineNuxtPlugin((nuxtApp) => {
  const track = useAnalytics()
  const router = useRouter()
  nuxtApp.hook('page:finish', () => {
    const path = routePattern(router.currentRoute.value)
    track('$pageview', { $current_url: `${location.origin}${path}`, $pathname: path })
  })
})
