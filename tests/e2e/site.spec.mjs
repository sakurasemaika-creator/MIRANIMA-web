import { createHash } from 'node:crypto';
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
        msBadge: document.querySelector('.nr-ms-badge').getAttribute('src'),
        msHref: document.querySelector('.nr-ms-badge-link').href,
        missingIds: [...document.querySelectorAll('[aria-describedby], [aria-labelledby], [aria-controls]')]
          .flatMap((el) => ['aria-describedby', 'aria-labelledby', 'aria-controls'].flatMap((a) => (el.getAttribute(a) || '').split(/\s+/).filter(Boolean)))
          .filter((id) => !document.getElementById(id)),
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        lang,
      };
    }, locale.lang);

    expect(report.brokenLocalImages, 'images from this site load').toEqual([]);
    expect(report.badge, 'the Google Play badge is in the page language').toMatch(new RegExp(`/google-play/${locale.lang}\\.webp$`));
    expect(report.msBadge, 'the Microsoft Store badge is in the page language').toMatch(new RegExp(`/microsoft-store/${locale.lang}\\.svg$`));
    expect(report.msHref, 'the Microsoft Store link goes to the NIARIM listing').toBe('https://apps.microsoft.com/detail/9N1M29B6ZLPQ');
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

test('store badges that cannot load become readable pills', async ({ page }) => {
  await page.route(/niarim\.miranima-studio\.com/, (route) => route.fulfill({ status: 404, body: '' }));
  await page.goto('/', { waitUntil: 'load' });
  for (const selector of ['.nr-play-badge-link', '.nr-ms-badge-link']) {
    const badge = page.locator(selector);
    await expect(badge).toHaveClass(/is-broken/);
    const box = await badge.boundingBox();
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.width).toBeGreaterThan(80);
  }
  await expect(page.locator('.phone.is-broken')).toHaveCount(3);
});

test('404 pages link to every language home', async ({ page }) => {
  await page.goto('/en/404.html', { waitUntil: 'domcontentloaded' });
  const links = page.locator('.nf-langs a');
  await expect(links).toHaveCount(7);
  await expect(page.locator('.nf-langs a[aria-current="page"]')).toHaveAttribute('href', '/en/');
  await expect(page.locator('.nf-langs a[hreflang="ja"]')).toHaveAttribute('href', '/');
});

/* Security headers (2026-12-17): _headers is what Cloudflare Pages serves, and the
   local test server does not apply it, so guard the file itself and replay its CSP
   on the document response to catch violations before they reach production. */
function globalHeaders() {
  const text = readFileSync(join(ROOT, '_headers'), 'utf8');
  const block = text.split(/\n(?=\/)/).find((part) => part.startsWith('/*\n'));
  expect(block, '_headers has a /* block').toBeTruthy();
  const headers = new Map();
  const detached = [];
  for (const line of block.split('\n').slice(1)) {
    const detach = line.match(/^\s+!\s*([\w-]+)\s*$/);
    if (detach) detached.push(detach[1].toLowerCase());
    const header = line.match(/^\s+([\w-]+):\s*(.+)$/);
    if (header) headers.set(header[1].toLowerCase(), header[2].trim());
  }
  return { headers, detached };
}

test('_headers carries the security headers for every path', () => {
  const { headers, detached } = globalHeaders();
  expect(headers.get('x-content-type-options')).toBe('nosniff');
  expect(headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
  expect(headers.get('strict-transport-security')).toBe('max-age=31536000; includeSubDomains');
  expect(headers.get('x-frame-options')).toBe('DENY');
  expect(headers.get('cross-origin-opener-policy')).toBe('same-origin');
  const permissions = headers.get('permissions-policy') || '';
  for (const feature of ['accelerometer', 'camera', 'geolocation', 'gyroscope',
    'magnetometer', 'microphone', 'payment', 'usb']) {
    expect(permissions, `Permissions-Policy disables ${feature}`).toContain(`${feature}=()`);
  }
  /* Pages adds Access-Control-Allow-Origin: * by default; detach it, never set it. */
  expect(detached).toContain('access-control-allow-origin');
  expect(headers.has('access-control-allow-origin')).toBe(false);

  const csp = headers.get('content-security-policy') || '';
  const directives = new Map(csp.split(';').map((part) => {
    const [name, ...values] = part.trim().split(/\s+/);
    return [name, values];
  }));
  expect(directives.get('default-src')).toEqual(["'self'"]);
  expect(directives.get('base-uri')).toEqual(["'self'"]);
  expect(directives.get('form-action')).toEqual(["'self'"]);
  expect(directives.get('frame-ancestors')).toEqual(["'none'"]);
  expect(directives.get('object-src')).toEqual(["'none'"]);
  expect(directives.get('font-src')).toEqual(["'self'"]);
  expect(directives.get('connect-src')).toEqual(["'self'"]);
  expect(directives.get('media-src')).toEqual(["'self'"]);
  expect(directives.get('manifest-src')).toEqual(["'self'"]);
  expect(directives.get('worker-src')).toEqual(["'self'"]);
  expect(directives.get('img-src')).toEqual(
    ["'self'", 'data:', 'https://niarim.miranima-studio.com']);
  expect(directives.has('upgrade-insecure-requests')).toBe(true);
  /* Inline styles (@font-face, style attributes) need unsafe-inline; scripts do not. */
  expect(directives.get('style-src')).toEqual(["'self'", "'unsafe-inline'"]);
  const scriptSrc = directives.get('script-src') || [];
  expect(scriptSrc).not.toContain("'unsafe-inline'");
  expect(scriptSrc[0]).toBe("'self'");
  /* The one inline script in the template is allowed by its exact hash, so editing
     that script without updating _headers fails here instead of in production. */
  const template = readFileSync(join(ROOT, 'src/template.html'), 'utf8');
  const inline = [...template.matchAll(/<script>([^<]*)<\/script>/g)].map((m) => m[1]);
  expect(inline, 'template inline scripts').toHaveLength(1);
  const hash = createHash('sha256').update(inline[0]).digest('base64');
  expect(scriptSrc).toEqual(["'self'", `'sha256-${hash}'`]);
});

test('pages load without CSP violations under the _headers policy', async ({ page }) => {
  const csp = globalHeaders().headers.get('content-security-policy');
  const violations = [];
  page.on('console', (message) => {
    if (/content security policy|refused to/i.test(message.text())) {
      violations.push(message.text());
    }
  });
  page.on('pageerror', (error) => violations.push(String(error)));
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() !== 'document') {
      await route.continue();
      return;
    }
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'content-security-policy': csp },
    });
  });
  for (const path of ['/', '/en/', '/en/404.html']) {
    await page.goto(path, { waitUntil: 'load' });
    if (path !== '/en/404.html') {
      /* The hashed inline script ran, so the hash in _headers is the right one. */
      await expect(page.locator('html')).toHaveClass(/\bjs\b/);
    }
  }
  expect(violations).toEqual([]);
});

test('the JSON-LD cannot break out of its script element', () => {
  /* tools/build.mjs writes locale/config strings into
     <script type="application/ld+json">; a literal "</script>" in one of
     them would end the element and put the rest on the page as markup, so
     the generator escapes "<" as a JSON unicode escape. Guard both the
     generator and every generated page. */
  const build = readFileSync(join(ROOT, 'tools/build.mjs'), 'utf8');
  expect(build).toContain(".replace(/</g, '\\\\u003c')");
  for (const locale of locales) {
    const html = readFileSync(
      join(ROOT, locale.path.replace(/^\//, ''), 'index.html'), 'utf8');
    const block = html.match(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
    expect(block, `${locale.lang} JSON-LD block`).toBeTruthy();
    expect(block[1], `${locale.lang} JSON-LD has no raw <`).not.toContain('<');
    expect(() => JSON.parse(block[1]), `${locale.lang} JSON-LD parses`)
      .not.toThrow();
  }
});

test('security.txt is served with a live contact and a future expiry', async ({ page }) => {
  const response = await page.request.get('/.well-known/security.txt');
  expect(response.status()).toBe(200);
  const text = await response.text();
  expect(text).toBe(readFileSync(join(ROOT, '.well-known/security.txt'), 'utf8'));
  const fields = new Map(text.trim().split('\n').map((line) => {
    const at = line.indexOf(':');
    return [line.slice(0, at).trim(), line.slice(at + 1).trim()];
  }));
  expect(fields.get('Contact'))
    .toBe('mailto:support@miranima-studio.com?subject=%5Bsecurity%5D');
  expect(fields.get('Preferred-Languages')).toBe('ja, en');
  expect(fields.get('Canonical'))
    .toBe('https://miranima-studio.com/.well-known/security.txt');
  expect(fields.get('Policy')).toContain('/SECURITY.md');
  const expires = Date.parse(fields.get('Expires') || '');
  expect(Number.isNaN(expires), 'Expires parses as a date').toBe(false);
  expect(expires, 'Expires is still in the future; renew security.txt').toBeGreaterThan(Date.now());
});
