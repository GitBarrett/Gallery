import type { Page } from '@playwright/test'
import { totpAt } from '../../server/modules/identity/domain/totp'
import { expect, test } from './fixtures'
import { hydrated, submitAndWait } from './helpers'

// Admin skeleton & MFA gate (T-18c, US-55, US-55.2): visitor -> signin, staff without MFA -> /mfa/setup,
// staff with MFA -> /admin accessible. Desktop Chromium only (sign-up limits shared by the CI address).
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

test('US-55 US-55.2 /admin redirects visitor to signin, staff without MFA to setup, and opens once MFA is verified', async ({
  page,
}) => {
  await page.goto('/admin')
  await expect(page).toHaveURL('/signin?redirect=/admin')

  const run = crypto.randomUUID().slice(0, 8)
  const email = `e2e.adm.${run}@example.com`
  const { body: invite } = await testRoute(page, '/__test/invite', 'POST')

  await page.goto(`/signup?invite=${invite.token}`)
  await hydrated(page)
  await page.getByRole('link', { name: 'Continue with Google' }).click()
  await page.getByRole('textbox', { name: 'Email' }).fill(email)
  await page.getByRole('button', { name: 'Allow' }).click()
  await expect(page).toHaveURL('/oauth/complete')
  await hydrated(page)
  await page.getByRole('textbox', { name: 'Username' }).fill(`e2e_a_${run}`)
  await page.getByRole('checkbox', { name: /at least 15/ }).check()
  await page.getByRole('button', { name: 'Create my account' }).click()
  await expect(page).toHaveURL('/')

  await testRoute(page, '/__test/staff', 'POST', { email })
  await page.goto('/admin')
  await expect(page).toHaveURL(/\/mfa\/setup/, { timeout: 15_000 })
  await hydrated(page) // before hydration, the form would submit natively instead of calling the API
  await expect(page.locator('.secret-code')).toBeVisible() // the secret comes from POST /api/auth/mfa/setup

  const secret = (await page.locator('.secret-code').textContent())?.trim() ?? ''
  await page.getByLabel('Verification code').fill(await totpAt(secret, step() - 1))
  await submitAndWait(page, page.getByRole('button', { name: 'Activate' }), '/api/auth/mfa/verify')
  await page.getByRole('button', { name: 'I have saved my codes' }).click()

  await expect(page).toHaveURL('/admin', { timeout: 15_000 })
  await expect(page.getByRole('heading', { level: 1, name: 'Administration' })).toBeVisible()
})
