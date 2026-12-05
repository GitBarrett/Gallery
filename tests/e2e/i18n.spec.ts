import { expect, test } from './fixtures'
import { hydrated } from './helpers'

// Bilingual site (T-07b, T-57t): English at `/` whatever the browser, French under `/fr/`, selector in the header.

test.describe('with a French browser', () => {
  test.use({ locale: 'fr-FR' })

  test('US-62.1 US-62.2 the site opens in English; the header selector switches to French and back', async ({
    page,
  }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/$/)
    await expect(page.locator('html')).toHaveAttribute('lang', 'en')
    await hydrated(page)

    const banner = page.getByRole('banner')
    await banner.getByRole('link', { name: 'Français' }).click()
    await expect(page).toHaveURL(/\/fr\/?$/)
    await expect(page.locator('html')).toHaveAttribute('lang', 'fr')
    await expect(page.getByRole('link', { name: 'Se connecter' })).toBeVisible()

    await banner.getByRole('link', { name: 'English' }).click()
    await expect(page).toHaveURL(/\/$/)
    await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible()
  })
})
