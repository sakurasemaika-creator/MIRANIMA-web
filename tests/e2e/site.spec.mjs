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

/* Each page asks Google Fonts only for the characters it shows (tools/build.mjs). A character missing from
   those lists would fall back to a system font, so check every character against them. */
for (const locale of locales) {
  test(`${locale.name} page: web font subsets cover every character on the page`, async ({ page }) => {
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.fulfill({ status: 200, body: '' }));
    await page.goto(locale.path, { waitUntil: 'domcontentloaded' });

    const result = await page.evaluate(() => {
      const textOf = (href) => new Set(new URL(href).searchParams.get('text'));
      const [sans, serif] = [...document.querySelectorAll('link[href*="fonts.googleapis.com/css2"]')]
        .map((link) => ({ family: new URL(link.href).searchParams.getAll('family').map((f) => f.split(':')[0]), chars: textOf(link.href) }));
      const missing = { sans: new Set(), serif: new Set() };
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const node = walker.currentNode;
        const el = node.parentElement;
        if (!el || el.closest('svg, script, style, noscript')) continue;
        const first = getComputedStyle(el).fontFamily.split(',')[0].replace(/["']/g, '').trim();
        const target = serif.family.includes(first) ? 'serif' : sans.family.includes(first) ? 'sans' : null;
        if (!target) continue;
        const have = target === 'serif' ? serif.chars : sans.chars;
        for (const ch of node.textContent.replace(/\s/g, '')) if (!have.has(ch)) missing[target].add(ch);
      }
      /* Labels that scripts swap in later. */
      for (const el of document.querySelectorAll('[data-label-close], [data-label-pause]')) {
        for (const ch of (el.dataset.labelClose || el.dataset.labelPause || '').replace(/\s/g, '')) if (!sans.chars.has(ch)) missing.sans.add(ch);
      }
      return { sans: [...missing.sans].join(''), serif: [...missing.serif].join(''), families: [sans.family, serif.family] };
    });

    expect(result.families[0].length, 'body fonts are requested').toBeGreaterThan(0);
    expect(result.families[1].length, 'headline font is requested').toBe(1);
    expect(result.sans, 'characters missing from the body font subset').toBe('');
    expect(result.serif, 'characters missing from the headline font subset').toBe('');
  });
}

for (const locale of locales) {
  test(`${locale.name} page: own images, references and layout hold together`, async ({ page }) => {
    await page.route(/fonts\.(googleapis|gstatic)\.com|niarim\.miranima-studio\.com/, (route) => route.fulfill({ status: 404, body: '' }));
    await page.setViewportSize({ width: 320, height: 640 });
    await page.goto(locale.path, { waitUntil: 'load' });

    const report = await page.evaluate(async (lang) => {
      const local = [...document.images].filter((img) => img.src.startsWith(location.origin));
      /* Load the lazy ones too. */
      await Promise.all(local.map((img) => { img.loading = 'eager'; return img.decode().catch(() => {}); }));
      return {
        brokenLocalImages: local.filter((img) => !img.complete || img.naturalWidth === 0).map((img) => img.getAttribute('src')),
        badge: document.querySelector('.nr-play-badge').getAttribute('src'),
        missingIds: [...document.querySelectorAll('[aria-describedby], [aria-labelledby], [aria-controls]')]
          .flatMap((el) => ['aria-describedby', 'aria-labelledby', 'aria-controls'].flatMap((a) => (el.getAttribute(a) || '').split(/\s+/).filter(Boolean)))
          .filter((id) => !document.getElementById(id)),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        lang,
      };
    }, locale.lang);

    expect(report.brokenLocalImages, 'images from this site load').toEqual([]);
    expect(report.badge, 'the Google Play badge is in the page language').toMatch(new RegExp(`/google-play/${locale.lang}\\.webp$`));
    expect(report.missingIds, 'ARIA references point at elements that exist').toEqual([]);
    expect(report.overflow, 'no sideways scrolling at 320px').toBe(0);
  });
}

test('social preview images are complete 1200 × 630 pictures', async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const sizes = await page.evaluate(async () => Promise.all(['ja', 'en', 'es', 'fr', 'ko', 'zh-Hans', 'zh-Hant'].map((lang) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      /* A truncated PNG still "loads" in Chrome but draws as a blank card: also look for the coloured wordmark. */
      const canvas = Object.assign(document.createElement('canvas'), { width: img.naturalWidth, height: img.naturalHeight });
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
      let coloured = 0;
      let missing = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) > 60) coloured++;
        if (data[i + 3] < 255) missing++;
      }
      resolve(`${lang} ${img.naturalWidth}x${img.naturalHeight}${coloured > 10000 && missing === 0 ? '' : ' incomplete'}`);
    };
    img.onerror = () => resolve(`${lang} broken`);
    img.src = `/assets/og/${lang}.png`;
  }))));
  expect(sizes).toEqual(['ja', 'en', 'es', 'fr', 'ko', 'zh-Hans', 'zh-Hant'].map((lang) => `${lang} 1200x630`));
});

test('the playback demo rests on the squash frame with reduced motion, and its button shows the right symbol', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.route(/fonts\.(googleapis|gstatic)\.com|niarim\.miranima-studio\.com/, (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('/', { waitUntil: 'domcontentloaded' });

  const play = page.locator('[data-fb-play]');
  const icon = page.locator('.fb-play-icon');
  await expect(page.locator('[data-fb-cell="4"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-fb-onion]')).toHaveAttribute('aria-pressed', 'true');
  await expect(icon).toHaveCSS('clip-path', /polygon/); // play triangle while stopped
  const width = (await play.boundingBox()).width;

  await play.click();
  await expect(page.locator('[data-flipbook]')).toHaveClass(/is-playing/);
  await expect(icon).toHaveCSS('clip-path', 'none'); // pause bars while playing
  expect((await play.boundingBox()).width, 'the button keeps its width').toBeCloseTo(width, 1);
  await context.close();
});
