import type { Page } from '@playwright/test'
import { totpAt } from '../../server/modules/identity/domain/totp'
import { expect, test } from './fixtures'
import { hydrated, submitAndWait } from './helpers'

// Staff MFA screens (T-18d, US-55.2, US-55.5): setup with QR + 10 recovery codes, OAuth sign-in -> TOTP challenge,
// recovery code sign-in, and replay rejection. Desktop Chromium only (sign-up limits shared by the CI address).
test.describe.configure({ timeout: 120_000 })

const testRoute = (page: Page, path: string, method: 'POST' | 'DELETE', body?: unknown) =>
  page.evaluate(
    async ([url, verb, json]) => {
      const r = await fetch(url!, {
        method: verb,
        headers: json ? { 'content-type': 'application/json' } : {},
        body: json ?? undefined,
      })
      return { status: r.status, body: r.status === 200 ? await r.json() : null }
    },
    [path, method, body ? JSON.stringify(body) : null],
  )

const step = () => Math.floor(Date.now() / 30_000)

test.beforeEach(async ({ page, browserName }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop' || browserName !== 'chromium', 'limits shared by the CI address')
  await page.goto('/signin')
  const reset = await testRoute(page, '/__test/rate-limits', 'DELETE')
  test.skip(reset.status === 404, 'test routes are only built for previews')
})

test('US-55.2 US-55.5 staff OAuth sign-in requires TOTP setup, then TOTP challenge, accepts a recovery code once and refuses reuse', async ({
  page,
  context,
}) => {
  const run = crypto.randomUUID().slice(0, 8)
  const email = `e2e.mfa.${run}@example.com`
  const { body: invite } = await testRoute(page, '/__test/invite', 'POST')

  // Sign up via fake Google OAuth
  await page.goto(`/signup?invite=${invite.token}`)
  await hydrated(page)
  await page.getByRole('link', { name: 'Continue with Google' }).click()
  await expect(page).toHaveURL(/\/__test\/oauth\/google\?/)
  await page.getByRole('textbox', { name: 'Email' }).fill(email)
  await page.getByRole('button', { name: 'Allow' }).click()
  await expect(page).toHaveURL('/oauth/complete')
  await hydrated(page)
  await page.getByRole('textbox', { name: 'Username' }).fill(`e2e_m_${run}`)
  await page.getByRole('checkbox', { name: /at least 15/ }).check()
  await page.getByRole('button', { name: 'Create my account' }).click()
  await expect(page).toHaveURL('/')

  // Promote to moderator, clear session, and sign back in via OAuth -> redirected to /mfa/setup
  await testRoute(page, '/__test/staff', 'POST', { email })
  await context.clearCookies()
  await page.goto('/signin')
  await hydrated(page)
  await page.getByRole('link', { name: 'Continue with Google' }).click()
  await page.getByRole('textbox', { name: 'Email' }).fill(email)
  await page.getByRole('button', { name: 'Allow' }).click()

  await expect(page).toHaveURL(/\/mfa\/setup/, { timeout: 15_000 })
  await hydrated(page)
  await expect(page.getByRole('heading', { level: 2, name: 'Set up two-factor authentication' })).toBeVisible()
  const secret = (await page.locator('.secret-code').textContent())?.trim() ?? ''
  expect(secret.length).toBeGreaterThanOrEqual(16)

  await page.getByLabel('Verification code').fill(await totpAt(secret, step() - 1))
  await submitAndWait(page, page.getByRole('button', { name: 'Activate' }), '/api/auth/mfa/verify')

  await expect(page.getByRole('heading', { level: 2, name: 'Save your recovery codes' })).toBeVisible()
  const codes = await page.locator('.codes li code').allTextContents()
  expect(codes).toHaveLength(10)
  await page.getByRole('button', { name: 'I have saved my codes' }).click()
  await expect(page).toHaveURL('/', { timeout: 15_000 })

  // Next OAuth sign-in requires TOTP challenge
  await context.clearCookies()
  await page.goto('/signin')
  await hydrated(page)
  await page.getByRole('link', { name: 'Continue with Google' }).click()
  await page.getByRole('textbox', { name: 'Email' }).fill(email)
  await page.getByRole('button', { name: 'Allow' }).click()
  await expect(page).toHaveURL(/\/mfa\/challenge/, { timeout: 15_000 })
  await hydrated(page) // before hydration, the form would submit natively instead of calling the API

  // Enter current TOTP code -> access granted
  const code = await totpAt(secret, step())
  await page.getByLabel('Verification code').fill(code)
  await submitAndWait(page, page.getByRole('button', { name: 'Verify' }), '/api/auth/mfa/challenge')
  await expect(page).toHaveURL('/', { timeout: 15_000 })

  // Next sign-in: use a recovery code once, then reuse must be refused
  await context.clearCookies()
  await page.goto('/signin')
  await hydrated(page)
  await page.getByRole('link', { name: 'Continue with Google' }).click()
  await page.getByRole('textbox', { name: 'Email' }).fill(email)
  await page.getByRole('button', { name: 'Allow' }).click()
  await expect(page).toHaveURL(/\/mfa\/challenge/, { timeout: 15_000 })
  await hydrated(page) // before hydration, the form would submit natively instead of calling the API

  await page.getByLabel('Verification code').fill(codes[0]!)
  await submitAndWait(page, page.getByRole('button', { name: 'Verify' }), '/api/auth/mfa/challenge')
  await expect(page).toHaveURL('/', { timeout: 15_000 })

  // Reusing the same recovery code is refused
  await context.clearCookies()
  await page.goto('/signin')
  await hydrated(page)
  await page.getByRole('link', { name: 'Continue with Google' }).click()
  await page.getByRole('textbox', { name: 'Email' }).fill(email)
  await page.getByRole('button', { name: 'Allow' }).click()
  await expect(page).toHaveURL(/\/mfa\/challenge/, { timeout: 15_000 })
  await hydrated(page) // before hydration, the form would submit natively instead of calling the API

  await page.getByLabel('Verification code').fill(codes[0]!)
  await submitAndWait(page, page.getByRole('button', { name: 'Verify' }), '/api/auth/mfa/challenge')
  await expect(page.getByRole('alert').filter({ hasText: 'Invalid code' })).toBeVisible()
})
