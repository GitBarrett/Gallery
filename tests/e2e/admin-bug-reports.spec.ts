import { expect, test } from './fixtures'
import { hydrated } from './helpers'
import { testRoute } from './members'

// Admin bug reports page (T-54b, US-60.8): visitor redirected to signin.
test.beforeEach(async ({ page, browserName }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop' || browserName !== 'chromium', 'limits shared by the CI address')
  await page.goto('/signin')
  const reset = await testRoute(page, '/__test/rate-limits', 'DELETE')
  test.skip(reset.status === 404, 'test routes are only built for previews')
})

test('US-60.8 /admin/bug-reports redirects visitors to signin', async ({ page }) => {
  await page.goto('/admin/bug-reports')
  await hydrated(page)
  await expect(page).toHaveURL('/signin?redirect=/admin/bug-reports')
})
