import { expect, test } from './fixtures'
import { hydrated } from './helpers'
import { testRoute } from './members'

// Admin invites page (T-53c, US-56.5): visitor redirected to signin.
test.beforeEach(async ({ page, browserName }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop' || browserName !== 'chromium', 'limits shared by the CI address')
  await page.goto('/signin')
  const reset = await testRoute(page, '/__test/rate-limits', 'DELETE')
  test.skip(reset.status === 404, 'test routes are only built for previews')
})

test('US-56.5 /admin/invites redirects visitors to signin', async ({ page }) => {
  await page.goto('/admin/invites')
  await hydrated(page)
  await expect(page).toHaveURL('/signin?redirect=/admin/invites')
})
