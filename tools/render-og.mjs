#!/usr/bin/env node
/**
 * Renders the social share image for every language: assets/og/<lang>.png (1200×630).
 *
 * NOTE: PNG was kept (not JPEG) because the snapshot push used from this
 * environment cannot send binary files: converting to JPEG would leave the
 * remote without the files the pages reference. If a binary-capable push
 * (plain git push) becomes available, JPEG q82 cuts these from 1.6 MB to
 * ~0.33 MB total; then also update src/template.html, tests/e2e/site.spec.mjs
 * and README.md from .png to .jpg.
 * Development tool only. Needs Playwright with Chromium (npm install && npx playwright install chromium,
 * or point PLAYWRIGHT_CHROMIUM_EXECUTABLE at an installed Chromium).
 * Usage: node tools/render-og.mjs
 */
import { readFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const ORDER = ['ja', 'en', 'es', 'fr', 'ko', 'zh-Hans', 'zh-Hant'];
const SERIF = {
  ja: '"Shippori Mincho"', en: '"Shippori Mincho"', es: '"Shippori Mincho"', fr: '"Shippori Mincho"',
  ko: '"Noto Serif KR"', 'zh-Hans': '"Noto Serif SC"', 'zh-Hant': '"Noto Serif TC"',
};
const LATIN = new Set(['en', 'es', 'fr']);
/* The Big Pop wordmark; its artwork sits at x 119–2216, y 118–451 of the 2400 × 560 file. */
const LOGO = `data:image/svg+xml;base64,${readFileSync(join(ROOT, 'assets/logo-big-pop.svg')).toString('base64')}`;
/* The language's own self-hosted font files (made by tools/build.mjs; run it first). */
const MANIFEST = JSON.parse(readFileSync(join(ROOT, 'assets/fonts/manifest.json'), 'utf8'));
const fontFaces = (lang) => MANIFEST[lang].map((f) => `@font-face{font-family:"${f.family}";font-weight:${f.weight};src:url(data:font/woff2;base64,${readFileSync(join(ROOT, f.file)).toString('base64')}) format("woff2")}`).join('');

const page = (l) => {
  const latin = LATIN.has(l.lang);
  const size = latin ? 62 : (l.lang === 'ko' ? 62 : 68);
  return `<!doctype html><html lang="${l.lang}"><head><meta charset="utf-8">
<style>${fontFaces(l.lang)}
html,body{margin:0}
body{width:1200px;height:630px;position:relative;overflow:hidden;color:#26334d;font-family:"DM Sans",sans-serif;
  background:radial-gradient(ellipse at 92% 8%,rgba(137,115,236,.18),transparent 40%),radial-gradient(ellipse at 4% 100%,rgba(49,199,193,.12),transparent 38%),linear-gradient(180deg,#fffdf8,#fff8ed)}
.card{position:absolute;inset:72px 80px 52px;display:flex;flex-direction:column}
.logo{width:520px;aspect-ratio:2097/333;overflow:hidden;flex:none}
.logo img{display:block;width:calc(100% * 2400 / 2097);margin:calc(-118 / 2097 * 100%) 0 0 calc(-119 / 2097 * 100%)}
.statement{flex:1;display:flex;flex-direction:column;justify-content:center;padding-bottom:8px}
.l{margin:0;display:flex;gap:16px;align-items:center;font-size:16px;font-weight:600;letter-spacing:.16em;color:#2662d3;text-transform:uppercase}
.l i{display:block;width:40px;height:3px;border-radius:2px;background:linear-gradient(90deg,#4381f5,#31c7c1)}
h1{margin:${latin ? 18 : 22}px 0 0 -2px;max-width:${latin ? 1000 : 1010}px;font-family:${SERIF[l.lang]},serif;font-weight:600;
  font-size:${size}px;line-height:${latin ? 1.12 : 1.36};letter-spacing:${latin ? '-.012em' : '0'};
  font-feature-settings:${latin || l.lang === 'ko' ? 'normal' : '"palt"'};text-wrap:balance;word-break:${l.lang === 'ko' ? 'keep-all' : 'normal'}}
.ph{display:inline-block}
.f{flex:none;display:flex;justify-content:space-between;border-top:1px solid #e5d9c8;padding-top:20px;
  font-size:16px;font-weight:600;letter-spacing:.16em;color:#5e6b83}
.f b{color:#26334d;letter-spacing:.2em}
</style></head><body>
<div class="card">
<div class="logo"><img src="${LOGO}" alt=""></div>
<div class="statement"><p class="l"><i></i>Independent software brand — Japan</p><h1>${l.t.hero.title}</h1></div>
<div class="f"><b>MIRANIMA</b><span>TOOLS THAT FOLLOW THE MAKER</span></div>
</div>
</body></html>`;
};

const outDir = join(ROOT, 'assets/og');
mkdirSync(outDir, { recursive: true });
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE || undefined;
const browser = await chromium.launch({ executablePath });
const context = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
for (const code of ORDER) {
  const l = JSON.parse(readFileSync(join(ROOT, `src/locales/${code}.json`), 'utf8'));
  const p = await context.newPage();
  await p.setContent(page(l), { waitUntil: 'networkidle' });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(300);
  await p.screenshot({ path: join(outDir, `${l.lang}.png`) });
  await p.close();
  console.log(`assets/og/${l.lang}.png`);
}
await browser.close();
