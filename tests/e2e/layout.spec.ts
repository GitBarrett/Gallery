import { createRequire } from 'node:module'
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { hydrated } from './helpers'

// Shared layout (T-07a), every public page (T-57d). shortcut: extend PAGES as pages are added; the privacy page holds
// the widest table. networkidle: leave a page once hydrated; WebKit takes its history.replaceState for a navigation
// otherwise
const STATIC_PAGES = ['/', '/explore', '/search?q=elwynn', '/privacy', '/terms', '/cookies', '/legal', '/help/quality']
const PAGES = [...STATIC_PAGES, '/signup', '/signin', '/verify-email', '/reset', '/v/wow-forever', '/feedback']

// Each test below walks every page: longer than the default 30 s
test.describe.configure({ timeout: 180_000 })

/** The photo page of the latest published capture, when the site holds one (previews after the upload specs). */
async function photoPage(page: Page): Promise<string[]> {
  await page.goto('/')
  const { items } = await page.evaluate(async () => (await fetch('/api/photos')).json())
  return items?.length ? [`/p/${items[0].id}`] : []
}
const INTERACTIVE = 'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])'
const axePath = createRequire(import.meta.url).resolve('axe-core')

async function seriousAxeViolations(page: Page) {
  await page.addScriptTag({ path: axePath })
  return page.evaluate(async () => {
    const { violations } = await (window as unknown as { axe: typeof import('axe-core') }).axe.run()
    return violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => v.id)
  })
}

test('US-67.1 below 768 px, the main navigation is a bottom tab bar with Upload in the centre', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  const tabBar = page.getByRole('navigation', { name: 'Main' })
  await expect(tabBar.getByRole('link')).toHaveText(['Explore', 'Search', 'Upload', 'Notifications', 'Profile'])
  const box = (await tabBar.boundingBox())!
  expect(box.y + box.height).toBeCloseTo(844, 0)
})

test('US-67.5 every interactive element has a touch target of at least 44 × 44 px', async ({ page }) => {
  for (const path of [...PAGES, ...(await photoPage(page))]) {
    await page.goto(path, { waitUntil: 'networkidle' })
    const small = await page.locator(INTERACTIVE).evaluateAll((elements) =>
      elements
        // A checkbox is touched through its whole label
        .map((element) => ({
          element,
          box: (element.matches('[type=checkbox]')
            ? (element.closest('label') ?? element)
            : element
          ).getBoundingClientRect(),
        }))
        .filter(({ box }) => box.width > 0 && (box.width < 44 || box.height < 44))
        .map(({ element, box }) => `${element.outerHTML.slice(0, 60)} ${box.width}×${box.height}`),
    )
    expect(small, path).toEqual([])
  }
})

test('US-67.6 no horizontal scroll at 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 })
  for (const path of [...PAGES, ...(await photoPage(page))]) {
    await page.goto(path, { waitUntil: 'networkidle' })
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow, path).toBeLessThanOrEqual(0)
  }
})

test('US-75.1 skip link first, every element reachable by keyboard with a visible focus', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'keyboard navigation is checked on desktop')
  for (const path of [...PAGES, ...(await photoPage(page))]) {
    await page.goto(path, { waitUntil: 'networkidle' })
    await page.keyboard.press('Tab')
    await expect(page.locator(':focus')).toHaveText('Skip to content')
    await page.keyboard.press('Enter')
    await expect(page.locator(':focus')).toHaveAttribute('id', 'content')

    await page.goto(path, { waitUntil: 'networkidle' })
    await page.keyboard.press('Tab')
    const reachable = await page
      .locator(INTERACTIVE)
      .evaluateAll((all) => all.filter((e) => e.checkVisibility()).length)
    const withoutFocusRing: string[] = []
    for (let i = 1; i < reachable; i++) {
      await page.keyboard.press('Tab')
      // The search field shows its ring on its frame (the form), a small button on its mark (the quality « ? »);
      // the Turnstile widget draws its own, in its frame
      const missing = await page.evaluate(() => {
        const e = document.activeElement
        if (!e || e === document.body || e.tagName === 'IFRAME' || e.closest('[data-turnstile]')) return null
        const ringed = [e, e.closest('form[role=search]'), e.firstElementChild].some(
          (x) => x && getComputedStyle(x).boxShadow !== 'none',
        )
        return ringed ? null : e.outerHTML.slice(0, 60)
      })
      if (missing) withoutFocusRing.push(missing)
    }
    expect(withoutFocusRing, path).toEqual([])
    expect(await seriousAxeViolations(page), path).toEqual([])
  }
})

test('US-75.6 no serious axe violation and no CSP violation on the home, the gallery and a photo page', async ({
  page,
}) => {
  // Reported by the browser before any script of the page (08-securite.md § 5)
  await page.addInitScript(() => {
    const seen: string[] = ((window as unknown as { cspViolations: string[] }).cspViolations = [])
    document.addEventListener('securitypolicyviolation', (e) => seen.push(`${e.effectiveDirective} ${e.blockedURI}`))
  })
  for (const path of ['/', '/explore', ...(await photoPage(page))]) {
    await page.goto(path, { waitUntil: 'networkidle' })
    expect(await page.evaluate(() => (window as unknown as { cspViolations: string[] }).cspViolations), path).toEqual(
      [],
    )
    expect(await seriousAxeViolations(page), path).toEqual([])
  }
})

test('US-75.4 transitions are neutralised with prefers-reduced-motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/')
  const duration = await page.getByRole('banner').evaluate((e) => parseFloat(getComputedStyle(e).transitionDuration))
  expect(duration).toBeLessThan(0.001)
})

// The header search keeps its room next to the nav on a desktop window (labels hide before the search is squeezed)
test('US-21.3 the header search keeps at least 230 px at a 1440 px window', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 })
  await page.goto('/')
  await hydrated(page)
  const box = await page.locator('header .search-input').boundingBox()
  expect(box?.width ?? 0).toBeGreaterThanOrEqual(230)
})
