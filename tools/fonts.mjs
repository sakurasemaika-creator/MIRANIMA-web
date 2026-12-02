/**
 * MIRANIMA — self-hosted web fonts (development tool, used by tools/build.mjs).
 *
 * Every language page gets its own WOFF2 files that hold only the characters the page shows. They are
 * cut from the original fonts (SIL Open Font License 1.1) published in the google/fonts repository at a
 * pinned commit, checked by SHA-256 and cached in .cache/fonts/ (not committed). The cut files go to
 * assets/fonts/<lang>/ with a content hash in the name, and assets/fonts/manifest.json records what each
 * file was cut from and for which characters, so a build whose text did not change reuses the committed
 * files and needs neither the sources nor the network.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';

const require = createRequire(import.meta.url);
const GOOGLE_FONTS = 'https://raw.githubusercontent.com/google/fonts/38f49ace70adb7c6cfa5953562eba3fd59a01cb7/ofl/';
const OFL = { dm: 'OFL-DMSans.txt', shippori: 'OFL-ShipporiMincho.txt', notoSans: 'OFL-NotoSansCJK.txt', notoSerif: 'OFL-NotoSerifCJK.txt' };

/* family (as named in the stylesheets) → source file, the weights the site uses, and how to cut it */
export const FONTS = {
  'DM Sans': [{ file: 'dmsans/DMSans[opsz,wght].ttf', sha256: '8cd08d97e89c24d0aa92edd2f0f4c8ee6195eee9b7c9f154865a58b02f0c1c0d', weight: '400 700', axes: { wght: { min: 400, max: 700 } }, license: OFL.dm }],
  'Shippori Mincho': [
    /* Without palt, like the Shippori Mincho that Google Fonts served before: the headlines keep their
       full-width kana spacing. */
    { file: 'shipporimincho/ShipporiMincho-Medium.ttf', sha256: '700e505afc4cded2338eba29478a041e04c1c2ea5114fbb3e0b04e76c302c5d8', weight: '500', license: OFL.shippori, without: ['palt'] },
    { file: 'shipporimincho/ShipporiMincho-SemiBold.ttf', sha256: 'bc7925544894a91466449adb73c6d943f50c3e53eb1c74d0673fe2dbafcd4d2d', weight: '600', license: OFL.shippori, without: ['palt'] },
  ],
  'Noto Sans JP': [{ file: 'notosansjp/NotoSansJP[wght].ttf', sha256: 'c2f3b4d463500a2ddcd3849cded1fceeb9fd6d1c32e6cbecd568453ba50fc68f', weight: '400 700', axes: { wght: { min: 400, max: 700 } }, license: OFL.notoSans }],
  'Noto Sans KR': [{ file: 'notosanskr/NotoSansKR[wght].ttf', sha256: '194018e6b2b293a7964f037b25c0249ce1418bc9ab3c971060a03aa57861e252', weight: '400 700', axes: { wght: { min: 400, max: 700 } }, license: OFL.notoSans }],
  'Noto Sans SC': [{ file: 'notosanssc/NotoSansSC[wght].ttf', sha256: 'a3041811a78c361b1de50f953c805e0244951c21c5bd412f7232ef0d899af0da', weight: '400 700', axes: { wght: { min: 400, max: 700 } }, license: OFL.notoSans }],
  'Noto Sans TC': [{ file: 'notosanstc/NotoSansTC[wght].ttf', sha256: '864727d210d54f2537bbe23b3a839436c3992af72de9322af5270897246bd44f', weight: '400 700', axes: { wght: { min: 400, max: 700 } }, license: OFL.notoSans }],
  'Noto Serif KR': [{ file: 'notoserifkr/NotoSerifKR[wght].ttf', sha256: '11f8d5de6f1b79195efba3828aaa2ec95c1178f5ae976fb23c8d53250a9938f3', weight: '500 600', axes: { wght: { min: 500, max: 600 } }, license: OFL.notoSerif }],
  'Noto Serif SC': [{ file: 'notoserifsc/NotoSerifSC[wght].ttf', sha256: '050080d9255a86808f2945bffac582b31ef32bc36411ce29563b4961670c66f9', weight: '500 600', axes: { wght: { min: 500, max: 600 } }, license: OFL.notoSerif }],
  'Noto Serif TC': [{ file: 'notoseriftc/NotoSerifTC[wght].ttf', sha256: '0077e18f57c6908f4a000969880940bdb0dad057c0e8d98b49dc364c3d1b09c6', weight: '500 600', axes: { wght: { min: 500, max: 600 } }, license: OFL.notoSerif }],
};
export const isHeadlineFamily = (family) => /Mincho|Serif/.test(family);
/* OpenType features the site uses: the ones browsers apply by default (shaping, kerning, ligatures, CJK
   punctuation spacing), plus tnum (font-variant-numeric: tabular-nums) and palt (the CJK headlines). Leaving the
   others out also leaves out the glyphs only they reach (vertical, width and ruby forms), halving the CJK files. */
const FEATURES = ['ccmp', 'locl', 'mark', 'mkmk', 'kern', 'liga', 'clig', 'calt', 'rlig', 'rvrn', 'tnum', 'palt', 'halt', 'chws'];

/* ---------- reading which characters a font maps (cmap formats 4 and 12) ---------- */
function cmapChars(view, cmapOffset) {
  const tables = view.getUint16(cmapOffset + 2);
  const records = [];
  for (let i = 0; i < tables; i++) {
    const r = cmapOffset + 4 + i * 8;
    records.push({ platform: view.getUint16(r), encoding: view.getUint16(r + 2), offset: cmapOffset + view.getUint32(r + 4) });
  }
  const chars = new Set();
  for (const { platform, encoding, offset } of records) {
    if (!(platform === 0 || (platform === 3 && (encoding === 1 || encoding === 10)))) continue;
    const format = view.getUint16(offset);
    if (format === 12) {
      const groups = view.getUint32(offset + 12);
      for (let g = 0; g < groups; g++) {
        const p = offset + 16 + g * 12;
        const start = view.getUint32(p);
        const end = view.getUint32(p + 4);
        const glyph = view.getUint32(p + 8);
        for (let c = start; c <= end; c++) if (glyph + (c - start) !== 0) chars.add(c);
      }
    } else if (format === 4) {
      const segs = view.getUint16(offset + 6) / 2;
      const ends = offset + 14;
      const starts = ends + segs * 2 + 2;
      const deltas = starts + segs * 2;
      const ranges = deltas + segs * 2;
      for (let s = 0; s < segs; s++) {
        const end = view.getUint16(ends + s * 2);
        const start = view.getUint16(starts + s * 2);
        const delta = view.getInt16(deltas + s * 2);
        const range = view.getUint16(ranges + s * 2);
        for (let c = start; c <= end && c !== 0xffff; c++) {
          let glyph;
          if (range === 0) glyph = (c + delta) & 0xffff;
          else {
            const at = ranges + s * 2 + range + (c - start) * 2;
            glyph = view.getUint16(at);
            if (glyph !== 0) glyph = (glyph + delta) & 0xffff;
          }
          if (glyph !== 0) chars.add(c);
        }
      }
    }
  }
  return chars;
}

/** Code points mapped by a TrueType/OpenType (sfnt) font. */
export function sfntChars(buffer) {
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const tables = view.getUint16(4);
  for (let i = 0; i < tables; i++) {
    const r = 12 + i * 16;
    if (buffer.toString('latin1', r, r + 4) === 'cmap') return cmapChars(view, view.getUint32(r + 8));
  }
  throw new Error('no cmap table');
}

/** Code points mapped by a WOFF2 font. */
export function woff2Chars(buffer) {
  if (buffer.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not a WOFF2 file');
  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  const tables = view.getUint16(12);
  const compressedLength = view.getUint32(20);
  let p = 48;
  const base128 = () => {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      const byte = view.getUint8(p++);
      value = value * 128 + (byte & 0x7f);
      if (!(byte & 0x80)) return value;
    }
    throw new Error('bad UIntBase128');
  };
  let offset = 0;
  let cmap = null;
  for (let i = 0; i < tables; i++) {
    const flags = view.getUint8(p++);
    let tag = null;
    if ((flags & 0x3f) === 0x3f) { tag = buffer.toString('latin1', p, p + 4); p += 4; }
    const known = flags & 0x3f;
    const name = tag || ({ 0: 'cmap', 10: 'glyf', 11: 'loca' })[known] || `#${known}`;
    const version = flags >> 6;
    const length = base128();
    const transformed = name === 'glyf' || name === 'loca' ? version === 0 : version !== 0;
    const stored = transformed ? base128() : length;
    if (name === 'cmap') cmap = { offset, length };
    offset += stored;
  }
  if (!cmap) throw new Error('no cmap table');
  const data = brotliDecompressSync(buffer.subarray(p, p + compressedLength));
  const table = data.subarray(cmap.offset, cmap.offset + cmap.length);
  return cmapChars(new DataView(table.buffer, table.byteOffset, table.byteLength), 0);
}

/* ---------- sources ---------- */
function source(root, src) {
  const cacheDir = join(root, '.cache/fonts');
  const path = join(cacheDir, src.file.replace(/\//g, '__'));
  const ok = () => existsSync(path) && createHash('sha256').update(readFileSync(path)).digest('hex') === src.sha256;
  return { path, ok, cacheDir };
}
async function loadSource(root, src) {
  const { path, ok, cacheDir } = source(root, src);
  if (!ok()) {
    mkdirSync(cacheDir, { recursive: true });
    const url = GOOGLE_FONTS + src.file.replace(/\[/g, '%5B').replace(/\]/g, '%5D');
    console.log(`Downloading ${src.file} …`);
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
    writeFileSync(path, Buffer.from(await response.arrayBuffer()));
    if (!ok()) throw new Error(`${src.file}: SHA-256 does not match the pinned file`);
  }
  return readFileSync(path);
}

/* ---------- cutting the files for one language ---------- */
const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const sortedChars = (text) => [...new Set([...text].filter((c) => !/\s/.test(c)))].sort().join('');

/**
 * @param root     repository root
 * @param lang     language code (output folder)
 * @param families [{ family, text }] — the characters each family has to cover
 * @param manifest the previous manifest entries for this language (reused when nothing changed)
 * @returns { faces: [{ family, weight, file, chars, missing }], changed }
 */
export async function buildLanguageFonts(root, lang, families, manifest = []) {
  /* The pinned tool version is part of each file's key; it is read from package.json, so a build whose text
     did not change needs neither node_modules nor the network. */
  const tool = `subset-font ${JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')).devDependencies['subset-font']}`;
  const dir = join(root, 'assets/fonts', lang);
  mkdirSync(dir, { recursive: true });
  const faces = [];
  let changed = false;
  for (const { family, text } of families) {
    for (const src of FONTS[family]) {
      const chars = sortedChars(text);
      const features = FEATURES.filter((f) => !(src.without || []).includes(f));
      const key = createHash('sha256').update(JSON.stringify([src.sha256, src.axes || null, features, 'no-vertical', chars, tool])).digest('hex').slice(0, 16);
      const previous = manifest.find((m) => m.family === family && m.weight === src.weight);
      if (previous && previous.key === key && existsSync(join(root, previous.file))) {
        faces.push(previous);
        continue;
      }
      const subsetFont = require('subset-font');
      const original = await loadSource(root, src);
      const available = sfntChars(original);
      const missing = [...chars].filter((c) => !available.has(c.codePointAt(0))).join('');
      const woff2 = await subsetFont(original, chars, {
        targetFormat: 'woff2',
        variationAxes: src.axes,
        keepFeatures: features,
        preserveNameIds: [0, 13, 14], // copyright, licence description and licence URL
        dropTables: ['vhea', 'vmtx'], // vertical writing is not used
      });
      const hash = createHash('sha256').update(woff2).digest('hex').slice(0, 10);
      const file = `assets/fonts/${lang}/${slug(family)}${src.weight.includes(' ') ? '' : `-${src.weight}`}.${hash}.woff2`;
      writeFileSync(join(root, file), woff2);
      faces.push({ family, weight: src.weight, file, key, license: `assets/fonts/${src.license}`, source: GOOGLE_FONTS + src.file, chars, missing });
      changed = true;
    }
  }
  /* Remove files of this language that are no longer used. */
  const keep = new Set(faces.map((f) => f.file.split('/').pop()));
  for (const name of readdirSync(dir)) if (!keep.has(name)) { rmSync(join(dir, name)); changed = true; }
  return { faces, changed };
}
