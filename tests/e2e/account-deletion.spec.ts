import { expect, test } from './fixtures'
import { hydrated, submitAndWait } from './helpers'
import { post, testRoute, verifiedMember } from './members'

// Account deletion (T-55a): the password confirms it, the member is signed out and hidden, then the mailed link cancels
// it and the member signs in again. Desktop only, a single sign-up: the CI address has 3 sign-ups per hour.
test.beforeEach(async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'limits shared by the CI address')
  await page.goto('/signin')
  const reset = await testRoute(page, '/__test/rate-limits', 'DELETE')
  test.skip(reset.status === 404, 'test routes are only built for previews')
})

// A sign-up, emails through the queue: longer than the default 30 s
test.describe.configure({ timeout: 180_000 })

const status = (page: import('@playwright/test').Page, path: string) =>
  page.evaluate(async (url) => (await fetch(url)).status, path)

test('US-09.1 US-09.3 US-09.4 a member deletes the account with the password, then the mailed link restores it', async ({
  page,
}) => {
  const member = await verifiedMember(page)
  await page.goto('/settings')
  await hydrated(page)
  const form = page.getByRole('form', { name: 'Delete my account' })
  await form.locator('input[type="password"]').fill(member.password)
  await submitAndWait(page, form.getByRole('button', { name: 'Delete my account' }), '/api/me/deletion')
  await expect(page).toHaveURL('/cancel-deletion?requested=1')
  await expect(page.getByRole('status').filter({ hasText: 'deleted in 30 days' })).toBeVisible()
  expect(await status(page, '/api/me')).toBe(401)
  expect(await status(page, `/api/users/${member.username}`)).toBe(404) // hidden (US-09.3)

  let token: string | undefined
  await expect
    .poll(
      async () => {
        const { body } = await testRoute(page, `/__test/mailbox?to=${encodeURIComponent(member.email)}`, 'GET')
        token = body?.text.match(/\/cancel-deletion#([\w-]+)/)?.[1]
        return token !== undefined
      },
      { timeout: 60_000 },
    )
    .toBe(true)
  await page.goto(`/cancel-deletion#${token}`)
  await expect(page.getByRole('status').filter({ hasText: 'The deletion is cancelled' })).toBeVisible()

  expect((await post(page, '/api/auth/signin', { email: member.email, password: member.password })).status).toBe(204)
  expect(await status(page, `/api/users/${member.username}`)).toBe(200)
})
