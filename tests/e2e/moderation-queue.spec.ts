import type { Page } from '@playwright/test'
import { totpAt } from '../../server/modules/identity/domain/totp'
import { expect, test } from './fixtures'
import { hydrated, submitAndWait } from './helpers'
import { post, publishCapture, testRoute, verifiedMember } from './members'

// Moderation queue (T-51b, US-52.1, US-52.2): a capture under review, a moderator past the TOTP publishes it with a
// reason. Desktop Chromium only (sign-up limits shared by the CI address).
test.describe.configure({ timeout: 180_000 })

/** A new member made moderator, past the TOTP setup that the queue asks first (US-55.2), back on the queue. */
async function moderatorOnQueue(page: Page, role: 'moderator' | 'admin' = 'moderator') {
  await page.goto('/signin')
  const moderator = await verifiedMember(page)
  expect((await post(page, '/__test/staff', { email: moderator.email, role })).status).toBe(200)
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
  return secret
}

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
  await moderatorOnQueue(page)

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

test('US-52.6 a moderator undoes the automatic removal of a capture from an email appeal', async ({
  page,
  context,
}) => {
  await verifiedMember(page)
  const run = crypto.randomUUID().slice(0, 8)
  const photoId = await publishCapture(page, { title: `Appeal ${run}_nsfw`, gameVersion: 'retail' }, 'rejected')

  await context.clearCookies()
  await moderatorOnQueue(page)
  const appeal = page.getByRole('region', { name: 'Email appeal' })
  await appeal.getByLabel('Address or identifier of the capture').fill(`https://example.com/p/${photoId}`)
  await appeal.getByRole('button', { name: 'Find' }).click() // a GET, which submitAndWait does not wait for
  await expect(appeal.getByText(/· Removed$/)).toBeVisible({ timeout: 15_000 })
  await appeal.getByLabel('Rule of the Terms').selectOption('other')
  await appeal.getByLabel('Reason told to the author').fill('Appeal accepted: nothing against the rules.')
  await submitAndWait(page, appeal.getByRole('button', { name: 'Undo the removal' }), '/api/admin/moderation/undo')
  await expect(appeal.getByRole('status')).toContainText('the capture is published again')

  // Published, and its variants written again from the original that came back from trash/
  expect((await testRoute(page, `/__test/photos/${photoId}`, 'GET')).body?.status).toBe('published')
  const imageStatus = () => page.evaluate(async (url) => (await fetch(url)).status, `/img/${photoId}/400`)
  await expect.poll(imageStatus, { timeout: 60_000 }).toBe(200)
})

test('US-82.6 a moderator removes an abusive link of a reported profile', async ({ page, context }) => {
  const member = await verifiedMember(page)
  const put = await page.evaluate(async () => {
    const body = JSON.stringify({ links: [{ platform: 'twitch', handle: 'shady_tv' }] })
    const r = await fetch('/api/me/social-links', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body,
    })
    return r.status
  })
  expect(put).toBe(204)
  const memberId = await page.evaluate(async () => (await (await fetch('/api/me')).json()).id as string)

  await context.clearCookies()
  await page.goto('/signin')
  await verifiedMember(page)
  const reported = await post(page, '/api/reports', { targetType: 'profile', targetId: memberId, reason: 'hate' })
  expect(reported.status).toBe(204)

  await context.clearCookies()
  await moderatorOnQueue(page)
  const card = page.getByRole('article', { name: `Profile · ${member.username}` })
  await card.getByRole('radio', { name: 'Remove the Twitch link (shady_tv)' }).check()
  await card.getByLabel('Rule of the Terms').selectOption('hate')
  await card.getByLabel('Reason told to the author').fill('Links to a channel full of insults.')
  await submitAndWait(
    page,
    card.getByRole('button', { name: 'Apply the decision' }),
    '/api/admin/moderation/remove-link',
  )
  await expect(page.getByRole('status').filter({ hasText: 'Twitch link removed' })).toBeVisible()
  await expect(card.getByRole('radio', { name: /Twitch/ })).toHaveCount(0)
})

test('US-53.1 a moderator suspends a reported profile for 3 days', async ({ page, context }) => {
  const member = await verifiedMember(page)
  const memberId = await page.evaluate(async () => (await (await fetch('/api/me')).json()).id as string)

  await context.clearCookies()
  await page.goto('/signin')
  await verifiedMember(page)
  expect((await post(page, '/api/reports', { targetType: 'profile', targetId: memberId, reason: 'hate' })).status).toBe(
    204,
  )

  await context.clearCookies()
  await moderatorOnQueue(page)
  const card = page.getByRole('article', { name: `Profile · ${member.username}` })
  await card.getByRole('radio', { name: 'Suspend' }).check()
  await card.getByLabel('Days of suspension (1 to 90)').fill('3')
  await card.getByLabel('Rule of the Terms').selectOption('hate')
  await card.getByLabel('Reason told to the author').fill('Insults in every comment of the week.')
  await submitAndWait(page, card.getByRole('button', { name: 'Apply the decision' }), '/api/admin/moderation/sanctions')
  await expect(page.getByRole('status').filter({ hasText: 'suspended for 3 days' })).toBeVisible()
  await expect(card).toHaveCount(0)
})

test('US-53.3 US-53.4 an admin bans a reported profile after a reauthentication', async ({ page, context }) => {
  const member = await verifiedMember(page)
  const memberId = await page.evaluate(async () => (await (await fetch('/api/me')).json()).id as string)

  await context.clearCookies()
  await page.goto('/signin')
  await verifiedMember(page)
  expect((await post(page, '/api/reports', { targetType: 'profile', targetId: memberId, reason: 'hate' })).status).toBe(
    204,
  )

  await context.clearCookies()
  const secret = await moderatorOnQueue(page, 'admin')
  const card = page.getByRole('article', { name: `Profile · ${member.username}` })
  await card.getByRole('radio', { name: 'Ban (admin)' }).check()
  await card.getByLabel('Rule of the Terms').selectOption('hate')
  await card.getByLabel('Reason told to the author').fill('Repeated hate after a suspension.')
  await submitAndWait(page, card.getByRole('button', { name: 'Apply the decision' }), '/api/admin/moderation/ban')

  // A ban asks for a reauthentication within 5 min (US-53.4), then runs again
  const dialog = page.getByRole('dialog', { name: 'Confirm it is you' })
  await expect(dialog).toBeVisible()
  await dialog.getByLabel('Verification code').fill(await totpAt(secret, Math.floor(Date.now() / 30_000)))
  await submitAndWait(page, dialog.getByRole('button', { name: 'Confirm' }), '/api/auth/reauth')
  await expect(page.getByRole('status').filter({ hasText: 'banned, told by email' })).toBeVisible()
  await expect(card).toHaveCount(0)
})
