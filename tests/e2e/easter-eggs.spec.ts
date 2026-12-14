import { expect, test } from './fixtures'
import { hydrated } from './helpers'

// Search easter eggs (T-72c, US-80.3): the answer replaces the results, no search is run
test('US-80.3 the mrglglgl search answers on the empty state, not with a result list', async ({ page }) => {
  await page.goto('/search?q=mrglglgl')
  await hydrated(page)
  await expect(page.getByText('Mrgl mrgl', { exact: false })).toBeVisible()
})

// AFK mode (US-80.5): the tab title gets a prefix after five minutes idle; the e2e clock is not fast-forwarded,
// so the title is only checked as a plain page title here (the rule itself is unit-tested in eggs.test.ts)
test('US-80.5 the page title has no AFK prefix while the visitor is active', async ({ page }) => {
  await page.goto('/')
  await hydrated(page)
  await expect(page).not.toHaveTitle(/^<AFK>/)
})

// Logo poke (T-72d, US-80.4): ten clicks within five seconds show the bubble
test('US-80.4 ten quick clicks on the logo show the poke bubble', async ({ page }) => {
  await page.goto('/search')
  await hydrated(page)
  const logo = page.locator('header .home')
  for (let i = 0; i < 10; i++) await logo.click({ noWaitAfter: true })
  await expect(page.getByRole('status').filter({ hasText: 'Stop poking me!' })).toBeVisible()
})
