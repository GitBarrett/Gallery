import { expect, test } from './fixtures'
import { hydrated } from './helpers'
import { testRoute } from './members'

// Admin settings & audit pages (T-53b, US-56, US-58.2): visitor redirected to signin.
test.beforeEach(async ({ page, browserName }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop' || browserName !== 'chromium', 'limits shared by the CI address')
  await page.goto('/signin')
  const reset = await testRoute(page, '/__test/rate-limits', 'DELETE')
  test.skip(reset.status === 404, 'test routes are only built for previews')
})

test('US-56 US-58.2 /admin/settings and /admin/audit redirect visitors to signin', async ({ page }) => {
  await page.goto('/admin/settings')
  await hydrated(page)
  await expect(page).toHaveURL('/signin?redirect=/admin/settings')

  await page.goto('/admin/audit')
  await hydrated(page)
  await expect(page).toHaveURL('/signin?redirect=/admin/audit')
})
