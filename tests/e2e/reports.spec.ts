import { expect, test } from './fixtures'
import { hydrated } from './helpers'
import { publishCapture, testRoute, verifiedMember } from './members'

// Content reports (T-50, US-51): visitor prompt and verified member report flow on a capture.
test.describe.configure({ timeout: 120_000 })

test.beforeEach(async ({ page, browserName }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop' || browserName !== 'chromium', 'limits shared by the CI address')
  await page.goto('/signin')
  const reset = await testRoute(page, '/__test/rate-limits', 'DELETE')
  test.skip(reset.status === 404, 'test routes are only built for previews')
})

test('US-51.1 US-51.5 visitor sees sign-in prompt and verified member can report another member capture', async ({
  page,
  context,
}) => {
  await verifiedMember(page)
  const photoId = await publishCapture(page, { title: 'Stormwind Keep', gameVersion: 'wow-forever' })

  // Visitor on photo page -> Report opens sign-in / legal prompt
  await context.clearCookies()
  await page.goto(`/p/${photoId}`)
  await hydrated(page)
  await page.getByRole('button', { name: 'Report' }).click()
  await expect(page.getByText('Sign in to report this content')).toBeVisible()
  await expect(page.getByRole('dialog').getByRole('link', { name: 'Legal notice' })).toHaveAttribute('href', '/legal')

  // Another verified member reports the capture
  await verifiedMember(page)
  await page.goto(`/p/${photoId}`)
  await hydrated(page)
  await page.getByRole('button', { name: 'Report' }).click()
  await page.getByRole('radio', { name: 'Spam' }).check()
  await page.getByRole('button', { name: 'Send report' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Report recorded.' })).toBeVisible()
})
