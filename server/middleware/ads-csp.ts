import { extendCspForAds } from '../platform/ads-csp'

export default defineEventHandler(async (event) => {
  if (event.path.startsWith('/api/')) return
  const container = event.context.container
  if (!container) return
  if (!(await container.settings())['features.ads']) return
  const existing = getResponseHeader(event, 'content-security-policy')
  if (typeof existing === 'string' && existing) {
    setResponseHeader(event, 'content-security-policy', extendCspForAds(existing))
  }
})
