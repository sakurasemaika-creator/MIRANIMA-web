#!/usr/bin/env node
/**
 * MIRANIMA — static page generator (development tool; the site itself has no build step).
 *
 * Reads  src/template.html, src/404.html, src/locales/*.json and site.config.js
 * Writes index.html + 404.html for Japanese at the root, and the same pair for every
 *        other language in its own folder (en/, es/, fr/, ko/, zh-hans/, zh-hant/),
 *        plus sitemap.xml.
 *
 * Usage: node tools/build.mjs
 * The generated files are committed, so Cloudflare Pages serves them as plain static files.
 */
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { FONTS, buildLanguageFonts, isHeadlineFamily } from './fonts.mjs';
import { minifyCSS, minifyJS } from './minify.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => readFileSync(join(ROOT, p), 'utf8');

/* Same language set and order as the NIARIM official site. */
const ORDER = ['ja', 'en', 'es', 'fr', 'ko', 'zh-Hans', 'zh-Hant'];
const PLAY_HL = { ja: 'ja', en: 'en', es: 'es', fr: 'fr', ko: 'ko', 'zh-Hans': 'zh-CN', 'zh-Hant': 'zh-TW' };
const CAPTURE_BASE = 'https://niarim.miranima-studio.com/assets/images/app-captures/';
/* Official Google Play badges in each page language, hosted by the NIARIM official site.
   BADGE_ART: where the artwork sits inside each 646 × 250 file (x, y, width, height), measured from the
   files on the NIARIM site; the page trims the transparent space around it. Re-measure if the files change. */
const BADGE_BASE = 'https://niarim.miranima-studio.com/assets/badges/google-play/';
/* Official Microsoft Store badges in each page language, also hosted by the NIARIM site. */
const MS_BADGE_BASE = 'https://niarim.miranima-studio.com/assets/badges/microsoft-store/';
const BADGE_ART = { en: [41, 41, 564, 168], default: [0, 29, 646, 192] };

const sandbox = { window: {} };
vm.runInNewContext(read('site.config.js'), sandbox);
const config = sandbox.window.MIRANIMA_CONFIG;
const SITE = config.siteUrl.replace(/\/?$/, '/');

const locales = ORDER.map((code) => JSON.parse(read(`src/locales/${code}.json`)));
const stylesheets = ['styles/core.css', 'styles/home.css'].map(read).join('\n');

/* ---------- Minified CSS/JS: the pages load *.min.* (with a content hash so the
   immutable cache in _headers never serves a stale file); the sources stay readable.
   Rebuilt on every build, so editing a source can never leave a stale minified copy. */
const MINIFIED = [
  ['styles/core.css', 'styles/core.min.css', minifyCSS],
  ['styles/home.css', 'styles/home.min.css', minifyCSS],
  ['site.config.js', 'site.config.min.js', minifyJS],
  ['script.js', 'script.min.js', minifyJS],
  ['flipbook.js', 'flipbook.min.js', minifyJS],
];
const minified = MINIFIED.map(([src, out, fn]) => {
  const text = fn(read(src));
  writeFileSync(join(ROOT, out), text);
  return text;
});
/* Guard against the classic minifier mistake: calc()/clamp()/min()/max() need spaces
   around + and - (tools/minify.mjs keeps them). Fail the build rather than ship CSS
   whose declarations silently drop. A + with no space on either side inside (...) is
   only valid as a number's sign, which never sits between two non-space characters. */
for (const text of minified) {
  /* A + inside a string literal is not an operator (e.g. the svg+xml in a data URI),
     and An+B microsyntax is valid without spaces in :nth-child(n+2) / :nth-child(4n+1)
     alike, so take both out first. Strings become "" so a + next to one still counts. */
  const scannable = text
    .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`/g, '""')
    .replace(/:nth-[a-z-]+\((?:[^()]|\([^()]*\))*\)/gi, '');
  if (/\([^()]*[^ (+][+][^ +)][^()]*\)/.test(scannable)) {
    throw new Error('minified CSS has a + operator without spaces (calc/clamp/min/max need them)');
  }
}
const assetHash = createHash('sha256').update(minified.join('\n')).digest('hex').slice(0, 8);
const template = read('src/template.html');
const notFoundTemplate = read('src/404.html');

/* ---------- helpers ---------- */
const esc = (value) => String(value)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const get = (obj, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);
/* Keeps a trailing icon on the same line as the last word (CJK: the last two characters). */
const ARROW_NE = '<svg class="icon" aria-hidden="true"><use href="#arrow-ne"/></svg>';
function withTrailingIcon(text, lang, icon = ARROW_NE) {
  const cjk = /^(ja|zh)/.test(lang);
  const match = cjk ? /^([\s\S]*?)(\S{1,2})$/.exec(text) : /^([\s\S]*?)(\S+)$/.exec(text);
  if (!match) return esc(text) + icon;
  return `${esc(match[1])}<span class="nowrap">${esc(match[2])}${icon}</span>`;
}
const withQuery = (url, key, value) => `${url}${url.includes('?') ? '&' : '?'}${key}=${encodeURIComponent(value)}`;

function render(tpl, data, label) {
  return tpl.replace(/\{\{\{\s*([\w.]+)\s*\}\}\}|\{\{\s*([\w.]+)\s*\}\}/g, (_, raw, plain) => {
    const key = raw || plain;
    const value = get(data, key);
    if (value === undefined) throw new Error(`${label}: no value for "${key}"`);
    return raw ? String(value) : esc(value);
  });
}

/* Every locale must define exactly the keys the Japanese source defines. */
function keysOf(obj, prefix = '') {
  return Object.entries(obj).flatMap(([k, v]) => (v && typeof v === 'object' ? keysOf(v, `${prefix}${k}.`) : [`${prefix}${k}`]));
}
const reference = keysOf(locales[0].t).sort().join('\n');
for (const l of locales) {
  const keys = keysOf(l.t).sort().join('\n');
  if (keys !== reference) {
    const a = new Set(reference.split('\n'));
    const b = new Set(keys.split('\n'));
    const missing = [...a].filter((k) => !b.has(k));
    const extra = [...b].filter((k) => !a.has(k));
    throw new Error(`${l.lang}.json keys differ — missing: ${missing.join(', ') || '-'}; extra: ${extra.join(', ') || '-'}`);
  }
}

/* ---------- Web fonts: each language gets its own WOFF2 files holding only the characters it shows ----------
   The Japanese, Korean and Chinese fonts have tens of thousands of characters; a page shows a few hundred.
   tools/fonts.mjs cuts the original fonts down to the characters of the language's pages and the files are
   served from this site. The headline (serif) font gets only the headline characters. A character missing
   from a file would fall back to a system font, so the lists are taken from the finished pages themselves,
   and the browser tests check every character on the page against the files. */
const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const SKIP = new Set(['head', 'script', 'style', 'noscript', 'svg', 'template', 'title']);
/* Classes whose text is set in the headline font: every selector that uses var(--serif), in the stylesheets
   and in a page's own <style>. */
const serifClasses = (css) => new Set([...css.matchAll(/([^{}]+)\{[^}]*font-family:\s*var\(--serif\)/g)]
  .flatMap((m) => [...m[1].matchAll(/\.([\w-]+)/g)].map((c) => c[1])));
const entity = (s) => s.replace(/&(#x?[\da-f]+|amp|lt|gt|quot|nbsp);/gi, (_, e) => (
  e[0] === '#' ? String.fromCodePoint(parseInt(e[1] === 'x' || e[1] === 'X' ? e.slice(2) : e.slice(1), e[1] === 'x' || e[1] === 'X' ? 16 : 10))
    : { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: '\u00a0' }[e.toLowerCase()]));
function pageText(html, serif) {
  const stack = [];
  let all = '';
  let headline = '';
  for (const m of html.matchAll(/<(\/?)([a-zA-Z][\w-]*)([^>]*?)(\/?)>|([^<]+)/g)) {
    const [, close, tag, attrs, selfClose, text] = m;
    if (text !== undefined) {
      if (stack.some((e) => e.skip)) continue;
      const t = entity(text);
      all += t;
      if (stack.some((e) => e.serif)) headline += t;
      continue;
    }
    const name = tag.toLowerCase();
    if (close) {
      const i = stack.map((e) => e.name).lastIndexOf(name);
      if (i >= 0) stack.length = i;
      continue;
    }
    if (VOID.has(name) || selfClose) continue;
    const cls = (/\bclass="([^"]*)"/.exec(attrs) || [, ''])[1].split(/\s+/);
    stack.push({ name, skip: SKIP.has(name), serif: cls.some((c) => serif.has(c)) });
  }
  return { all, headline };
}
const ASCII = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('');
const FONT_HEAD = '<!--font-head-->';
const MANIFEST = 'assets/fonts/manifest.json';
const manifest = (() => { try { return JSON.parse(read(MANIFEST)); } catch { return {}; } })();

/* The characters each font of a language must hold: body fonts get every character of the language's pages
   (plus ASCII and the labels scripts swap in later); the headline font gets the headline characters. */
function fontText(pages, extraText) {
  let all = ASCII + extraText;
  let headline = '';
  for (const html of pages) {
    const css = stylesheets + [...html.matchAll(/<style>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
    const text = pageText(html, serifClasses(css));
    all += text.all;
    headline += text.headline;
  }
  return { all, headline };
}

/* @font-face rules. `prefix` is how the page reaches the site root ('', '../' or '/'). The fonts are not
   preloaded, with one exception: DM Sans. The hero label is set in DM Sans, and its fallback (Arial, even
   with the 103.9% size-adjust in core.css) is wide enough that the label wraps to two lines until DM Sans
   arrives, moving the h1 and everything below it up by one line (18px) — that swap was the es CLS 0.226
   (the h1's own Shippori swap does not change its height). So DM Sans is preloaded and the label is set
   in it from the first paint. The other faces stay non-preloaded: on a slow connection a preload competes
   with the stylesheets and the hero image and pushed LCP back by 150–250 ms, and their size-matched
   fallback faces keep their swaps from moving the layout. */
function fontHead(faces, prefix) {
  const rules = faces.map((f) => `@font-face{font-family:"${f.family}";src:url(${prefix}${f.file}) format("woff2");font-weight:${f.weight};font-style:normal;font-display:swap}`);
  const dm = faces.find((f) => f.family === 'DM Sans');
  const preload = dm ? `  <link rel="preload" as="font" type="font/woff2" crossorigin href="${prefix}${dm.file}">\n` : '';
  return `${preload}  <style>${rules.join('')}</style>`;
}

/* Relative link from one language page to another (works on Pages and from the file system). */
const relLink = (from, to) => (from.path ? '../' : '') + to.path || './';

/* ---------- NIARIM "ball bounce" sample (same frames as the NIARIM official site demo) ---------- */
const FRAMES = [
  { cx: 18, rx: 5, t: 'translate(18 18) rotate(-40)' },
  { cx: 31, rx: 6, t: 'translate(31 32) rotate(-28) scale(.96 1.06)' },
  { cx: 43, rx: 7.5, t: 'translate(43 49) rotate(-16) scale(.92 1.12)' },
  { cx: 53, rx: 9, t: 'translate(53 64) rotate(-6) scale(.92 1.1)' },
  { cx: 62, rx: 15, t: 'translate(62 73.4) scale(1.45 .66) rotate(8)' },
  { cx: 72, rx: 9, t: 'translate(72 60) rotate(20) scale(.92 1.12)' },
  { cx: 84, rx: 7, t: 'translate(84 44) rotate(34) scale(.96 1.05)' },
  { cx: 97, rx: 6, t: 'translate(97 32) rotate(46)' },
];
const START = 4; // the squash frame: the most telling still when nothing plays

function flipbook(t) {
  const n = FRAMES.length;
  const pad = (i) => String(i + 1).padStart(2, '0');
  const defs = [
    '<clipPath id="fb-ball-clip"><circle r="10"/></clipPath>',
    '<g id="fb-ball"><circle r="10" fill="#f06858"/><g clip-path="url(#fb-ball-clip)"><rect x="-3.4" y="-14" width="6.8" height="28" fill="#f8e0a0"/><path d="M-3.4 -14v28M3.4 -14v28" stroke="#282838" stroke-width="1.1" vector-effect="non-scaling-stroke"/></g><ellipse cx="-5" cy="-4.6" rx="2.8" ry="1.3" fill="#fff" opacity=".6"/><circle r="10" fill="none" stroke="#282838" stroke-width="1.6" vector-effect="non-scaling-stroke"/></g>',
    '<g id="fb-ground"><path d="M4 80H116" stroke="#282838" stroke-width="1.6" vector-effect="non-scaling-stroke"/><path d="M14 80l-1.5-3M16 80v-3.4M18 80l1.5-3M100 80l-1.5-3M102 80v-3.4M104 80l1.5-3" stroke="#282838" stroke-width="1.2" stroke-linecap="round" fill="none" vector-effect="non-scaling-stroke"/></g>',
    ...FRAMES.map((f, i) => `<g id="fb-f${i}"><ellipse class="fb-shadow" cx="${f.cx}" cy="81" rx="${f.rx}" ry="1.6"/><use href="#fb-ball" transform="${f.t}"/></g>`),
    ...FRAMES.map((f, i) => `<circle id="fb-g${i}" r="10" transform="${f.t}"/>`),
  ];
  const cells = FRAMES.map((_, i) => (
    `<li><button class="fb-cell" type="button" data-fb-cell="${i}" aria-pressed="${i === START}" aria-label="${esc(t.flip.frame.replace('{n}', i + 1))}">`
    + `<svg viewBox="0 0 120 90" aria-hidden="true" focusable="false"><use href="#fb-ground"/><use href="#fb-f${i}"/></svg>`
    + `<span class="fb-cell-no">${pad(i)}</span></button></li>`
  ));
  return [
    '        <div class="fb-stage">',
    '          <p class="label fb-label" lang="en">Playback<span>8 fps</span></p>',
    `          <svg class="fb-view" viewBox="0 0 120 90" role="img" aria-labelledby="fb-title">`,
    `            <title id="fb-title">${esc(t.flip.title)}</title>`,
    `            <defs>${defs.join('')}</defs>`,
    '            <use href="#fb-ground"/>',
    `            <use class="fb-ghost fb-ghost-prev" href="#fb-g${START - 1}" data-fb-prev/>`,
    `            <use class="fb-ghost fb-ghost-next" href="#fb-g${START + 1}" data-fb-next/>`,
    `            <use href="#fb-f${START}" data-fb-current/>`,
    '          </svg>',
    '        </div>',
    '        <div class="fb-side">',
    `          <p class="label fb-strip-label"><span lang="en">Frames</span><span><span data-fb-count>${pad(START)}</span> / ${String(n).padStart(2, '0')}</span></p>`,
    `          <ol class="fb-cells" aria-label="${esc(t.flip.frames)}">`,
    ...cells.map((c) => `            ${c}`),
    '          </ol>',
    '          <div class="fb-controls">',
    `            <button class="fb-btn fb-play" type="button" data-fb-play hidden><span class="fb-play-icon" aria-hidden="true"></span><span class="fb-play-label"><span data-fb-play-label>${esc(t.flip.play)}</span><span class="fb-play-sizer" aria-hidden="true">${esc(t.flip.play)}<br>${esc(t.flip.pause)}</span></span></button>`,
    `            <button class="fb-btn fb-onion" type="button" data-fb-onion aria-pressed="true" hidden><span class="fb-onion-icon" aria-hidden="true"><i></i><i></i></span>${esc(t.flip.onion)}</button>`,
    '          </div>',
    `          <p class="fb-caption">${esc(t.flip.caption)}</p>`,
    '        </div>',
  ].join('\n');
}

/* Structured data: the studio (Organization), this language version of its website,
   the page itself, and NIARIM as the studio's product. The explicit @id links and
   sameAs profile help search engines treat MIRANIMA as one entity across the brand
   site, the NIARIM site and the official YouTube channel. */
const jsonld = (l) => JSON.stringify({
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'Organization',
      '@id': `${SITE}#organization`,
      name: 'MIRANIMA',
      alternateName: 'ミラニマ',
      url: SITE,
      logo: `${SITE}assets/apple-touch-icon.png`,
      email: config.contactEmail,
      description: l.t.meta.description,
      sameAs: ['https://www.youtube.com/@MIRANIMA_App'],
      brand: { '@type': 'Brand', name: 'NIARIM', url: config.niarimUrl },
    },
    {
      '@type': 'WebSite',
      '@id': `${SITE + l.path}#website`,
      url: SITE + l.path,
      name: 'MIRANIMA',
      alternateName: 'ミラニマ',
      description: l.t.meta.description,
      inLanguage: l.lang,
      publisher: { '@id': `${SITE}#organization` },
    },
    {
      '@type': 'WebPage',
      '@id': `${SITE + l.path}#webpage`,
      url: SITE + l.path,
      name: l.t.meta.title,
      description: l.t.meta.description,
      inLanguage: l.lang,
      isPartOf: { '@id': `${SITE + l.path}#website` },
      about: { '@id': `${SITE}#organization` },
      primaryImageOfPage: `${SITE}assets/og/${l.lang}.jpg`,
    },
    {
      '@type': 'SoftwareApplication',
      '@id': `${config.niarimUrl}#app`,
      name: 'NIARIM',
      operatingSystem: 'Android, Windows',
      applicationCategory: 'MultimediaApplication',
      description: l.t.product.lead,
      url: withQuery(config.niarimUrl, 'lang', l.niarimLang),
      installUrl: config.googlePlayUrl,
      downloadUrl: [config.googlePlayUrl, config.microsoftStoreUrl],
      inLanguage: l.lang,
      author: { '@id': `${SITE}#organization` },
      publisher: { '@id': `${SITE}#organization` },
    },
  ],
}, null, 2).replace(/^/gm, '  ')
  /* The JSON sits inside <script type="application/ld+json">, where a
     literal "</script>" in a locale or config string would end the element
     and put the rest of the string on the page as markup. JSON.stringify
     does not escape "<", so write it as a JSON unicode escape, which
     JSON reads back as the same character. */
  .replace(/</g, '\\u003c');

const alternates = [
  ...locales.map((l) => `  <link rel="alternate" hreflang="${l.lang}" href="${SITE}${l.path}">`),
  `  <link rel="alternate" hreflang="x-default" href="${SITE}">`,
].join('\n');

/* ---------- write pages ---------- */
const written = [];
for (const l of locales) {
  const data = {
    ...l,
    assetHash,
    root: l.path ? '../' : '',
    site: SITE,
    url: SITE + l.path,
    year: new Date().getFullYear(),
    fontHead: FONT_HEAD,
    niarimUrl: withQuery(config.niarimUrl, 'lang', l.niarimLang),
    legalUrl: withQuery(config.niarimLegalUrl, 'lang', l.niarimLang),
    playUrl: withQuery(config.googlePlayUrl, 'hl', PLAY_HL[l.lang]),
    msUrl: config.microsoftStoreUrl,
    captureBase: CAPTURE_BASE,
    contactEmail: config.contactEmail,
    supportEmail: config.supportEmail,
    alternates,
    jsonld: jsonld(l),
    ogLocaleAlternates: locales.filter((a) => a !== l).map((a) => `  <meta property="og:locale:alternate" content="${a.ogLocale}">`).join('\n'),
    flipbook: flipbook(l.t),
    /* Shown on translated pages only (empty in Japanese): who replies and how, and which text prevails. */
    contactNote: l.t.contact.languageNote ? `\n          <p class="contact-note">${esc(l.t.contact.languageNote)}</p>` : '',
    translationNote: l.t.studio.translationNote ? `\n          <p class="facts-note">${l.t.studio.translationNote}</p>` : '',
    storeNote: l.t.product.storeNote ? `\n          <p class="product-store-note" id="store-note">${esc(l.t.product.storeNote)}</p>` : '',
    storeDescribedBy: l.t.product.storeNote ? ' aria-describedby="store-note"' : '',
    badgeUrl: `${BADGE_BASE}${l.lang}.webp`,
    msBadgeUrl: `${MS_BADGE_BASE}${l.lang}.svg`,
    badgeArt: ((a) => `--art-x:${a[0]};--art-y:${a[1]};--art-w:${a[2]};--art-h:${a[3]}`)(BADGE_ART[l.lang] || BADGE_ART.default),
    legalLinkText: withTrailingIcon(l.t.studio.legalLink, l.lang),
    /* The link's last word sits in a .nowrap span with the arrow icon, which some tools read
       back as joined to the previous word ("CommercialTransactions"). Give the link an explicit
       accessible name with the words spaced correctly, including the new-tab note. */
    legalLinkLabel: esc(`${l.t.studio.legalLink} ${l.t.a11y.newTab}`),
    /* The ja UI labels (Menu / Close / Language / Back to top) are set in English by design;
       tell assistive tech so they are not read with Japanese pronunciation. */
    uiLang: l.lang === 'ja' ? 'en' : l.lang,
    /* The 404 page is also served at unknown addresses, so its language links are absolute:
       a visitor who landed on the wrong language's 404 can still reach their own home page. */
    langItems404: locales.map((target) => (
      `      <li><a href="/${target.path}" hreflang="${target.lang}" lang="${target.lang}"${target.lang === l.lang ? ' aria-current="page"' : ''}>${esc(target.name)}</a></li>`
    )).join('\n'),
    langItems: locales.map((target) => (
      `          <li><a href="${relLink(l, target)}" hreflang="${target.lang}" lang="${target.lang}"${target.lang === l.lang ? ' aria-current="page"' : ''}>${esc(target.name)}</a></li>`
    )).join('\n'),
  };
  const dir = join(ROOT, l.path);
  mkdirSync(dir, { recursive: true });
  const pages = { 'index.html': render(template, data, `${l.lang}/index.html`), '404.html': render(notFoundTemplate, data, `${l.lang}/404.html`) };
  /* Text that scripts put on the page later: the menu button and the playback button labels. */
  const scriptText = [l.t.ui.menu, l.t.ui.close, l.t.flip.play, l.t.flip.pause].join('');
  const text = fontText(Object.values(pages), scriptText);
  for (const family of l.fonts) if (!FONTS[family]) throw new Error(`${l.lang}.json: no font source for "${family}" (tools/fonts.mjs)`);
  /* The language switchers show every language's name in that language's own body font (core.css), so the
     page also gets a few characters of the other Japanese, Korean and Chinese fonts. */
  const bodyFamily = (x) => x.fonts.find((f) => f !== 'DM Sans' && !isHeadlineFamily(f));
  const nameFonts = locales.filter((t) => t !== l && bodyFamily(t) && bodyFamily(t) !== bodyFamily(l))
    .map((t) => ({ family: bodyFamily(t), text: t.name }));
  const { faces } = await buildLanguageFonts(ROOT, l.lang, [
    ...l.fonts.map((family) => ({ family, text: isHeadlineFamily(family) ? text.headline : text.all })),
    ...nameFonts,
  ], manifest[l.lang]);
  manifest[l.lang] = faces;
  /* The 404 page is also served at unknown addresses, so it reaches the fonts from the site root. */
  writeFileSync(join(dir, 'index.html'), pages['index.html'].replace(FONT_HEAD, () => fontHead(faces, data.root)));
  writeFileSync(join(dir, '404.html'), pages['404.html'].replace(FONT_HEAD, () => fontHead(faces, '/')));
  written.push(`${l.path || '/'}index.html`, `${l.path || '/'}404.html`);
}

writeFileSync(join(ROOT, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);

/* ---------- sitemap with language alternates ---------- */
const sitemap = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
  ...locales.map((l) => [
    '  <url>',
    `    <loc>${SITE}${l.path}</loc>`,
    ...locales.map((a) => `    <xhtml:link rel="alternate" hreflang="${a.lang}" href="${SITE}${a.path}"/>`),
    `    <xhtml:link rel="alternate" hreflang="x-default" href="${SITE}"/>`,
    // Image sitemap extension: the localized OGP artwork is the page's
    // representative image (also its primaryImageOfPage).
    `    <image:image><image:loc>${SITE}assets/og/${l.lang}.jpg</image:loc></image:image>`,
    '  </url>',
  ].join('\n')),
  '</urlset>',
  '',
].join('\n');
writeFileSync(join(ROOT, 'sitemap.xml'), sitemap);

console.log(`Built ${written.length} pages for ${locales.length} languages + sitemap.xml`);
