import { expect, test } from '@playwright/test';

const locales = [
  { name: 'Japanese', path: '/', lang: 'ja' },
  { name: 'English', path: '/en/', lang: 'en' },
  { name: 'Spanish', path: '/es/', lang: 'es' },
  { name: 'French', path: '/fr/', lang: 'fr' },
  { name: 'Korean', path: '/ko/', lang: 'ko' },
  { name: 'Simplified Chinese', path: '/zh-hans/', lang: 'zh-Hans' },
  { name: 'Traditional Chinese', path: '/zh-hant/', lang: 'zh-Hant' },
];

for (const locale of locales) {
  test(`${locale.name} page renders its main sections`, async ({ page }) => {
    const response = await page.goto(locale.path, { waitUntil: 'domcontentloaded' });

    expect(response, `Expected a response for ${locale.path}`).not.toBeNull();
    expect(response.status()).toBe(200);
    await expect(page.locator('html')).toHaveAttribute('lang', locale.lang);
    await expect(page.locator('#hero-title')).toBeVisible();
    await expect(page.locator('#niarim')).toBeAttached();
    await expect(page.locator('#studio')).toBeAttached();
    await expect(page.locator('#contact')).toBeAttached();
    await expect(page.locator('.site-footer')).toBeAttached();
  });
}

test('mobile navigation opens and closes accessibly', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const menuButton = page.locator('[data-menu-btn]');
  const menu = page.locator('#menu');

  await expect(menuButton).toBeVisible();
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
  await expect(menu).toBeHidden();

  await menuButton.click();
  await expect(menuButton).toHaveAttribute('aria-expanded', 'true');
  await expect(menu).toBeVisible();
  await expect(menu.locator('a[href="#niarim"]')).toBeVisible();

  await menuButton.click();
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false');
  await expect(menu).toBeHidden();
});

test('the main call to action navigates to the NIARIM section', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const cta = page.locator('.hero-actions a[href="#niarim"]');
  await expect(cta).toBeVisible();
  await cta.click();

  await expect(page).toHaveURL(/#niarim$/);
  await expect(page.locator('#niarim')).toBeInViewport();
});
