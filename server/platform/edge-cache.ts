type EdgeCache = {
  match(url: string): Promise<Response | undefined>
  put(url: string, response: Response): Promise<void>
}

/** API Cache of the Worker (03 § Pipeline image 6); absent in Node and inactive on workers.dev. */
export const edgeCache = () => (globalThis as { caches?: { default?: EdgeCache } }).caches?.default

/** Cache key of an image: its path only, so an added query string cannot bypass the cache. */
export const edgeCacheKey = (url: URL) => `${url.origin}${url.pathname}`

export const imageNotFound = () => new Response(null, { status: 404, headers: { 'cache-control': 'no-store' } })
