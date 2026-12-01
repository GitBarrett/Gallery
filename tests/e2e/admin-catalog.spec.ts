import { expect, test } from './fixtures'
import { hydrated, submitAndWait } from './helpers'
import { staffPastTotp, testRoute } from './members'

// Admin catalog page (T-53a, US-54): visitor redirected to signin.
test.beforeEach(async ({ page, browserName }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop' || browserName !== 'chromium', 'limits shared by the CI address')
  await page.goto('/signin')
  const reset = await testRoute(page, '/__test/rate-limits', 'DELETE')
  test.skip(reset.status === 404, 'test routes are only built for previews')
})

test('US-54 /admin/catalog redirects visitors to signin', async ({ page }) => {
  await page.goto('/admin/catalog')
  await hydrated(page)
  await expect(page).toHaveURL('/signin?redirect=/admin/catalog')
})

test('US-54.1 US-54.2 an admin adds a version, finds it in the navigation, cannot delete a used one, deletes an empty one', async ({
  page,
}) => {
  test.setTimeout(120_000)
  await staffPastTotp(page, '/admin/catalog', 'admin')
  const slug = `e2e-${crypto.randomUUID().slice(0, 6)}`
  const add = page.getByRole('form', { name: 'Add the version' })
  await add.getByLabel('Identifier (URL)').fill(slug)
  await add.getByLabel('Name (EN)').fill('E2E Realm')
  await add.getByLabel('Name (FR)').fill('Royaume E2E')
  await submitAndWait(page, add.getByRole('button', { name: 'Add the version' }), '/api/admin/game-versions')
  await expect(page.getByRole('form', { name: slug })).toBeVisible()

  // A version holding captures is archived, never deleted (US-54.2)
  const used = page.getByRole('form', { name: 'retail' })
  await submitAndWait(page, used.getByRole('button', { name: 'Delete' }), '/api/admin/game-versions/retail')
  await expect(page.getByRole('alert').filter({ hasText: 'holds captures' })).toBeVisible()

  await page.goto(`/v/${slug}`)
  await expect(page.getByRole('heading', { level: 1 })).toContainText('E2E Realm')
  await page.goto('/admin/catalog')
  await hydrated(page)
  await submitAndWait(
    page,
    page.getByRole('form', { name: slug }).getByRole('button', { name: 'Delete' }),
    `/api/admin/game-versions/${slug}`,
  )
  await expect(page.getByRole('status').filter({ hasText: 'Version deleted.' })).toBeVisible()
})
