import type { Page } from '@playwright/test'
import { expect, test } from './fixtures'
import { testRoute, verifiedMember } from './members'

// Share from the phone's gallery (T-66, US-66): the POST of the share target emulated by a form submitted in the
// page, which the service worker answers. Chromium only (service worker), desktop only (sign-up limits), previews only.
test.beforeEach(async ({ page, browserName }, testInfo) => {
  test.skip(browserName !== 'chromium' || testInfo.project.name !== 'desktop', 'service worker, sign-up limits')
  await page.goto('/')
  const sw = await page.evaluate(async () => (await fetch('/sw.js')).status)
  test.skip(sw !== 200, 'no service worker outside production builds')
  const reset = await testRoute(page, '/__test/rate-limits', 'DELETE')
  test.skip(reset.status === 404, 'test routes are only built for previews')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
})

/** What Android does when an image is shared to the installed app: a multipart POST to the manifest's action. */
async function share(page: Page) {
  const jpeg = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(1920, 1080)
    const context = canvas.getContext('2d')!
    context.fillStyle = '#7fb3d5'
    context.fillRect(0, 0, 1920, 1080)
    const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.9 })
    return [...new Uint8Array(await blob.arrayBuffer())]
  })
  await page.evaluate(() => {
    const form = Object.assign(document.createElement('form'), {
      action: '/share-target',
      method: 'post',
      enctype: 'multipart/form-data',
    })
    form.append(Object.assign(document.createElement('input'), { type: 'file', name: 'capture', id: 'shared' }))
    document.body.append(form)
  })
  await page.locator('#shared').setInputFiles({ name: 'shared.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(jpeg) })
  await page.evaluate(() => (document.querySelector('#shared')!.closest('form') as HTMLFormElement).submit())
}

test('US-66.1 an image shared to the installed app opens the upload with the image already chosen', async ({
  page,
}) => {
  await verifiedMember(page)
  await share(page)
  await expect(page).toHaveURL('/upload?shared=1')
  await expect(page.getByText('✓ 1920 × 1080, within 640–7680 px')).toBeVisible()
})

test('US-66.2 signed out, the member signs in then finds the upload with the shared image', async ({ page }) => {
  await share(page)
  await expect(page).toHaveURL(/\/signin\?redirect=/)
  expect(new URL(page.url()).searchParams.get('redirect')).toBe('/upload?shared=1')
  await verifiedMember(page)
  await page.goto('/upload?shared=1')
  await expect(page.getByText('✓ 1920 × 1080, within 640–7680 px')).toBeVisible()
})
