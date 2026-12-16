import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { woff2Chars } from '../../tools/fonts.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');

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

/* Each language page has its own WOFF2 files holding only the characters it shows (tools/build.mjs and
   tools/fonts.mjs). A character missing from a file would fall back to a system font, so check every
   character on the page against the characters the files actually map. */
for (const locale of locales) {
  test(`${locale.name} page: self-hosted font subsets cover every character on the page`, async ({ page }) => {
    const external = [];
    page.on('request', (request) => { if (/fonts\.(googleapis|gstatic)\.com/.test(request.url())) external.push(request.url()); });
    await page.route(/niarim\.miranima-studio\.com/, (route) => route.fulfill({ status: 404, body: '' }));
    await page.goto(locale.path, { waitUntil: 'load' });

    const found = await page.evaluate(() => {
      const faces = [];
      for (const sheet of document.styleSheets) {
        for (const rule of sheet.cssRules) {
          if (!(rule instanceof CSSFontFaceRule)) continue;
          const url = /url\("?([^")]+)"?\)/.exec(rule.style.getPropertyValue('src'));
          if (!url) continue; // the size-matched local() fallback faces
          const src = url[1];
          faces.push({
            family: rule.style.getPropertyValue('font-family').replace(/["']/g, ''),
            weight: rule.style.getPropertyValue('font-weight'),
            path: new URL(src, sheet.href || location.href).pathname,
          });
        }
      }
      const runs = [];
      const add = (el, text) => {
        const cs = getComputedStyle(el);
        runs.push({ family: cs.fontFamily.split(',')[0].replace(/["']/g, '').trim(), weight: Number(cs.fontWeight), text: text.replace(/\s/g, '') });
      };
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const el = walker.currentNode.parentElement;
        if (el && !el.closest('svg, script, style, noscript')) add(el, walker.currentNode.textContent);
      }
      /* Labels that scripts swap in later. */
      for (const el of document.querySelectorAll('[data-label-close]')) add(el.querySelector('[data-menu-label]') || el, el.dataset.labelClose);
      for (const el of document.querySelectorAll('[data-label-pause]')) add(el.querySelector('[data-fb-play-label]') || el, el.dataset.labelPause);
      const preloads = [...document.querySelectorAll('link[rel="preload"][as="font"]')].map((l) => new URL(l.href).pathname);
      return { faces, runs, preloads };
    });

    const manifest = JSON.parse(readFileSync(join(ROOT, 'assets/fonts/manifest.json'), 'utf8'))[locale.lang];
    expect(external, 'no font is loaded from Google Fonts').toEqual([]);
    expect(found.faces.length, '@font-face rules are on the page').toBeGreaterThan(0);
    const files = new Map();
    for (const face of found.faces) {
      const buffer = readFileSync(join(ROOT, decodeURIComponent(face.path)));
      const entry = manifest.find((m) => `/${m.file}` === face.path);
      expect(entry, `${face.path} is listed in the manifest`).toBeTruthy();
      files.set(face, { chars: woff2Chars(buffer), missing: new Set(entry.missing) });
    }
    for (const path of found.preloads) expect(found.faces.some((f) => f.path === path), `${path} is preloaded and declared`).toBe(true);

    /* The face the browser picks for a weight: the one whose range holds it, otherwise the nearest. */
    const faceFor = (family, weight) => {
      const candidates = found.faces.filter((f) => f.family === family);
      const range = (f) => f.weight.split(' ').map(Number);
      return candidates.find((f) => { const [a, b = a] = range(f); return weight >= a && weight <= b; })
        || candidates.sort((x, y) => Math.abs(range(x)[0] - weight) - Math.abs(range(y)[0] - weight))[0];
    };
    const missing = {};
    for (const run of found.runs) {
      const face = faceFor(run.family, run.weight);
      if (!face) continue; // a system font by design (none today)
      const { chars, missing: notInFont } = files.get(face);
      for (const ch of run.text) {
        if (!chars.has(ch.codePointAt(0)) && !notInFont.has(ch)) (missing[`${face.family} ${face.weight}`] ||= new Set()).add(ch);
      }
    }
    expect(Object.fromEntries(Object.entries(missing).map(([k, v]) => [k, [...v].join('')])), 'characters missing from the font files').toEqual({});
  });
}

for (const locale of locales) {
  test(`${locale.name} page: own images, references and layout hold together`, async ({ page }) => {
    await page.route(/niarim\.miranima-studio\.com/, (route) => route.fulfill({ status: 404, body: '' }));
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
    img.src = `/assets/og/${lang}.jpg`;
  }))));
  expect(sizes).toEqual(['ja', 'en', 'es', 'fr', 'ko', 'zh-Hans', 'zh-Hant'].map((lang) => `${lang} 1200x630`));
});

test('the playback demo rests on the squash frame with reduced motion, and its button shows the right symbol', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' });
  const page = await context.newPage();
  await page.route(/niarim\.miranima-studio\.com/, (route) => route.fulfill({ status: 404, body: '' }));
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

/* Design-audit regressions (2026-12-13): tap targets, the hero label wrap, the reel tab
   stop, menu focus containment, broken remote images and the 404 language links. */
test('mail addresses keep a 44px tap target on a phone', async ({ page }) => {
  await page.route(/niarim\.miranima-studio\.com/, (route) => route.fulfill({ status: 404, body: '' }));
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  for (const mail of await page.locator('.mail-address').all()) {
    const box = await mail.boundingBox();
    expect(box.height, 'mail tap target height').toBeGreaterThanOrEqual(44);
  }
});

test('the hero label wraps as one sentence on a phone, not split to both edges', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const label = page.locator('.hero-label');
  const box = await label.boundingBox();
  const text = label.locator('> span:last-child');
  const textBox = await text.boundingBox();
  /* The text block starts right after the rule and wraps inside itself. */
  expect(textBox.x - box.x).toBeLessThan(60);
  expect(textBox.width).toBeLessThan(box.width);
});

test('the capture reel is not a dead tab stop in its grid layouts', async ({ page }) => {
  await page.route(/niarim\.miranima-studio\.com/, (route) => route.fulfill({ status: 404, body: '' }));
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('[data-reel-scroller]')).toHaveAttribute('tabindex', '-1');
  /* On a phone the captures are a 2-column grid, not a sideways reel (2026-12-15),
     so nothing overflows there either and it stays out of the tab order. */
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('[data-reel-scroller]')).toHaveAttribute('tabindex', '-1');
  const columns = await page.locator('.reel-track').evaluate(
    (el) => getComputedStyle(el).gridTemplateColumns.split(' ').length,
  );
  expect(columns, 'phone captures form a 2-column grid').toBe(2);
});

test('the open mobile menu keeps focus out of the skip link and brand', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/fr/', { waitUntil: 'domcontentloaded' });
  await page.locator('[data-menu-btn]').click();
  const inert = await page.evaluate(() => ({
    skip: document.querySelector('.skip-link').inert,
    brand: document.querySelector('.site-header .brand').inert,
    main: document.querySelector('#main').inert,
  }));
  expect(inert).toEqual({ skip: true, brand: true, main: true });
});

test('a Play badge that cannot load becomes a readable pill', async ({ page }) => {
  await page.route(/niarim\.miranima-studio\.com/, (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('/', { waitUntil: 'load' });
  const badge = page.locator('.nr-play-badge-link');
  await expect(badge).toHaveClass(/is-broken/);
  const box = await badge.boundingBox();
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.width).toBeGreaterThan(80);
  await expect(page.locator('.phone.is-broken')).toHaveCount(3);
});

test('404 pages link to every language home', async ({ page }) => {
  await page.goto('/en/404.html', { waitUntil: 'domcontentloaded' });
  const links = page.locator('.nf-langs a');
  await expect(links).toHaveCount(7);
  await expect(page.locator('.nf-langs a[aria-current="page"]')).toHaveAttribute('href', '/en/');
  await expect(page.locator('.nf-langs a[hreflang="ja"]')).toHaveAttribute('href', '/');
});
