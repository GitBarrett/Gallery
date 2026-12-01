import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { hydrated, submitAndWait } from './helpers'
import { publishCapture, staffPastTotp, testRoute } from './members'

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

test('US-54.1 US-54.2 an admin adds versions, one holding a capture is archived not deleted, an empty one is deleted', async ({
  page,
}) => {
  test.setTimeout(240_000)
  await staffPastTotp(page, '/admin/catalog', 'admin')
  const run = crypto.randomUUID().slice(0, 6)
  const add = async (slug: string, name: string) => {
    const form = page.getByRole('form', { name: 'Add the version' })
    await form.getByLabel('Identifier (URL)').fill(slug)
    await form.getByLabel('Name (EN)').fill(name)
    await form.getByLabel('Name (FR)').fill(name)
    await submitAndWait(page, form.getByRole('button', { name: 'Add the version' }), '/api/admin/game-versions')
    await expect(page.getByRole('form', { name: slug })).toBeVisible()
  }

  // Only the versions this test creates are touched: never a shared one such as retail
  const used = `e2e-used-${run}`
  const empty = `e2e-empty-${run}`
  try {
    await add(used, `Used ${run}`)
    await add(empty, `Empty ${run}`)
    await page.goto(`/v/${empty}`)
    await expect(page.getByRole('heading', { level: 1 })).toContainText(`Empty ${run}`)

    // A version holding a capture is archived, never deleted (US-54.2)
    await publishCapture(page, { title: `Catalogue ${run}`, gameVersion: used })
    await page.goto('/admin/catalog')
    await hydrated(page)
    const usedForm = page.getByRole('form', { name: used })
    await submitAndWait(page, usedForm.getByRole('button', { name: 'Delete' }), `/api/admin/game-versions/${used}`)
    await expect(page.getByRole('alert').filter({ hasText: 'holds captures' })).toBeVisible()
    await submitAndWait(page, usedForm.getByRole('button', { name: 'Archive' }), `/api/admin/game-versions/${used}`)
    await expect(usedForm.getByRole('button', { name: 'Restore' })).toBeVisible()

    const emptyForm = page.getByRole('form', { name: empty })
    await submitAndWait(page, emptyForm.getByRole('button', { name: 'Delete' }), `/api/admin/game-versions/${empty}`)
    await expect(page.getByRole('status').filter({ hasText: 'Version deleted.' })).toBeVisible()
    await expect(emptyForm).toHaveCount(0)
  } finally {
    // The preview database is reused between runs: a failed run must not leave its versions in the tabs
    await removeVersions(page, [used, empty])
  }
})

/** Deletes each version, or archives it when it holds a capture; one already gone is ignored. */
const removeVersions = (page: Page, slugs: string[]) =>
  page
    .evaluate(async (list) => {
      for (const slug of list) {
        const url = `/api/admin/game-versions/${slug}`
        const deleted = await fetch(url, { method: 'DELETE' })
        if (deleted.status === 409)
          await fetch(url, {
            method: 'PATCH',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ archived: true }),
          })
      }
    }, slugs)
    .catch(() => undefined) // the page may be closed after a timeout: nothing more to do
