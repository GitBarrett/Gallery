import { expect, test } from './fixtures'
import { hydrated, submitAndWait } from './helpers'
import { testRoute, verifiedMember } from './members'

// Bug reports reception in the browser (US-60, T-54a): /feedback page, global modal from footer,
// visitor category restriction, anti-bot <3s neutral confirmation, and rate-limit alert.

test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'bug report limits shared by the CI address')
  await page.goto('/signin')
  const reset = await testRoute(page, '/__test/rate-limits', 'DELETE')
  test.skip(reset.status === 404, 'test routes are only built for previews')
})

test('US-60.2 US-60.4 visitor sees only cant_sign_in in footer modal and fast submit shows neutral confirmation', async ({
  page,
}) => {
  const warnings: string[] = []
  page.on('console', (msg) => {
    if (msg.text().includes('No match found for location')) warnings.push(msg.text())
  })

  await page.goto('/feedback')
  await hydrated(page)
  expect(warnings).toEqual([])

  await page.goto('/')
  await hydrated(page)
  await page.getByRole('link', { name: 'Report a bug' }).click()
  const dialog = page.getByRole('dialog', { name: 'Report a bug' })
  await expect(dialog).toBeVisible()
  await expect(dialog.locator('select option')).toHaveText(['Account and sign-in'])

  await dialog.getByLabel(/Describe the problem/).fill('Cannot sign in using my email address from the sign-in modal.')
  await expect(dialog.getByRole('button', { name: 'Send report' })).toBeEnabled({ timeout: 30_000 })
  await submitAndWait(page, dialog.getByRole('button', { name: 'Send report' }), '/api/bug-reports')
  await expect(dialog.getByRole('status').filter({ hasText: 'Report received, thank you!' })).toBeVisible()
})

test('US-60.1 US-60.3 verified member submits report after 3s, sees reference, and 2nd report hits young account 1/day limit', async ({
  page,
}) => {
  await verifiedMember(page)
  await page.goto('/feedback')
  await hydrated(page)

  await expect(page.locator('select option')).toHaveCount(6)
  await page.getByLabel(/What went wrong/).selectOption('upload_failed')
  await page
    .getByLabel(/Describe the problem/)
    .fill('The upload page stays on converting after dropping a large PNG screenshot.')

  // Wait > 3s so anti-bot elapsed timer allows real persistence
  await page.waitForTimeout(3200)
  await expect(page.getByRole('button', { name: 'Send report' })).toBeEnabled({ timeout: 30_000 })
  await submitAndWait(page, page.getByRole('button', { name: 'Send report' }), '/api/bug-reports')
  await expect(page.getByRole('status').filter({ hasText: /BR-\d{4}-[0-9A-F]{4}/ })).toBeVisible()

  await page.goto('/feedback')
  await hydrated(page)
  await expect(page.getByRole('alert').filter({ hasText: "You've reached the limit" })).toBeVisible()
})
