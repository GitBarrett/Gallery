import { totpAt } from '../../server/modules/identity/domain/totp'
import { expect, test } from './fixtures'
import { hydrated, submitAndWait } from './helpers'
import { post, publishCapture, testRoute, verifiedMember } from './members'

// Moderation queue (T-51b, US-52.1, US-52.2): a capture under review, a moderator past the TOTP publishes it with a
// reason. Desktop Chromium only (sign-up limits shared by the CI address).
test.describe.configure({ timeout: 180_000 })

test.beforeEach(async ({ page, browserName }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop' || browserName !== 'chromium', 'limits shared by the CI address')
  await page.goto('/signin')
  const reset = await testRoute(page, '/__test/rate-limits', 'DELETE')
  test.skip(reset.status === 404, 'test routes are only built for previews')
})

test('US-52.1 US-52.2 a moderator publishes a capture under review with a reason and a rule', async ({
  page,
  context,
}) => {
  const author = await verifiedMember(page)
  const run = crypto.randomUUID().slice(0, 8)
  const photoId = await publishCapture(page, { title: `Review ${run}_review`, gameVersion: 'retail' }, 'pending_review')

  await context.clearCookies()
  await page.goto('/signin')
  const moderator = await verifiedMember(page)
  expect((await post(page, '/__test/staff', { email: moderator.email })).status).toBe(200)

  // The queue asks for the TOTP first (US-55.2), then comes back
  await page.goto('/admin/moderation')
  await expect(page).toHaveURL(/\/mfa\/setup/, { timeout: 15_000 })
  await hydrated(page)
  await expect(page.locator('.secret-code')).toBeVisible()
  const secret = (await page.locator('.secret-code').textContent())?.trim() ?? ''
  await page.getByLabel('Verification code').fill(await totpAt(secret, Math.floor(Date.now() / 30_000) - 1))
  await submitAndWait(page, page.getByRole('button', { name: 'Activate' }), '/api/auth/mfa/verify')
  await page.getByRole('button', { name: 'I have saved my codes' }).click()
  await expect(page).toHaveURL('/admin/moderation', { timeout: 15_000 })
  await hydrated(page)

  const card = page.getByRole('article', { name: `Capture · ${author.username}` })
  await expect(card.getByRole('img')).toBeVisible()
  await card.getByRole('radio', { name: 'Publish' }).check()
  await card.getByLabel('Rule of the Terms').selectOption('other')
  await card.getByLabel('Reason told to the author').fill('Nothing against the rules after a closer look.')
  await submitAndWait(page, card.getByRole('button', { name: 'Apply the decision' }), '/api/admin/moderation/decisions')
  await expect(page.getByRole('status').filter({ hasText: 'Decision applied: Publish.' })).toBeVisible()
  await expect(card).toHaveCount(0)
  expect((await testRoute(page, `/__test/photos/${photoId}`, 'GET')).body?.status).toBe('published')
})
