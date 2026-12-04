/// <reference lib="webworker" />
// Service worker (ADR-008, injectManifest): precached shell and offline pages, then the rules of ./rules.ts.
// A new version waits for the user: skipWaiting only on the update toast's Reload (US-65, SKIP_WAITING message).
import { ExpirationPlugin } from 'workbox-expiration'
import { cleanupOutdatedCaches, matchPrecache, precacheAndRoute } from 'workbox-precaching'
import { registerRoute, setCatchHandler } from 'workbox-routing'
import { CacheFirst, NetworkFirst, NetworkOnly, StaleWhileRevalidate } from 'workbox-strategies'
import { cacheRule, IMG_CACHE, offlinePage, SHARED_CAPTURE } from './rules'

declare const self: ServiceWorkerGlobalScope

// Image shared from the phone's gallery (US-66.1): kept in a cache, then the upload form takes it; signed out, the
// form sends to sign-in and back to this URL (US-66.2), the image still waiting
registerRoute(
  ({ url }) => url.origin === self.location.origin && url.pathname === '/share-target',
  async ({ request }) => {
    const file = (await request.formData()).get('capture')
    if (file instanceof File) {
      const headers = { 'content-type': file.type, 'x-file-name': encodeURIComponent(file.name) }
      await (await caches.open(SHARED_CAPTURE.cache)).put(SHARED_CAPTURE.key, new Response(file, { headers }))
    }
    return Response.redirect(new URL('/upload?shared=1', self.location.origin).href, 303)
  },
  'POST',
)

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') void self.skipWaiting()
  // Sign-out (US-64.4): no page or public read of the previous member stays on a shared device
  if (event.data?.type === 'CLEAR_USER_CACHES')
    event.waitUntil(Promise.all(['pages', 'api-public'].map((name) => caches.delete(name))))
})

precacheAndRoute(self.__WB_MANIFEST)
cleanupOutdatedCaches()

const DAY = 24 * 60 * 60
const ruleOf = ({ url, request }: { url: URL; request: Request }) =>
  cacheRule(url, { method: request.method, mode: request.mode, sameOrigin: url.origin === self.location.origin })

registerRoute(
  (options) => ruleOf(options) === 'pages',
  // The cached page only when the network fails (Q106): a slow answer is waited for, since the page is rendered for
  // the member who is signed in (header, like, comments) and a cached one may be another session's or out of date
  new NetworkFirst({
    cacheName: 'pages',
    plugins: [new ExpirationPlugin({ maxEntries: 30, maxAgeSeconds: 7 * DAY })],
  }),
)
registerRoute(
  (options) => ruleOf(options) === 'api-public',
  new StaleWhileRevalidate({
    cacheName: 'api-public',
    plugins: [
      new ExpirationPlugin({ maxEntries: 100, maxAgeSeconds: DAY }),
      // A deleted capture (404) or a hidden one (410) leaves the cache: only 200 answers replace an entry
      {
        fetchDidSucceed: async ({ request, response }) => {
          if (response.status === 404 || response.status === 410)
            await (await caches.open('api-public')).delete(request)
          return response
        },
      },
    ],
  }),
)
// Display images (US-64.1, US-64.6): immutable, so cache first; CacheFirst only stores 200 answers
registerRoute(
  (options) => ruleOf(options) === 'img',
  new CacheFirst({
    cacheName: 'img',
    plugins: [new ExpirationPlugin({ ...IMG_CACHE, purgeOnQuotaError: true })],
  }),
)
// Private pages: network only, but still the offline page rather than the browser error
registerRoute(
  ({ request, url }) => request.mode === 'navigate' && url.origin === self.location.origin,
  new NetworkOnly(),
)

setCatchHandler(async ({ request, url }) =>
  request.mode === 'navigate'
    ? ((await matchPrecache(offlinePage(url.pathname))) ?? Response.error())
    : Response.error(),
)
