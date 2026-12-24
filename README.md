# MIRANIMA Official Brand Website

MIRANIMAのブランドサイトです。静的HTML / CSS / JavaScriptで構成し、PC・タブレット・スマートフォンに対応します。

## Brand meaning

- **MIRROR + ANIMA** — クリエイターの魂や感性を映し、思い描いた表現を自分の手で形にできる鏡のようなツール。
- **MIRAI + ANIMATION** — 未来のアニメーションや新しい表現をつくる人を支えること。
- 道具に合わせて表現を変えるのではなく、つくる人の表現から道具を考えることを大切にしています。

## Current product

- **NIARIM** — Android・Windows向けの手描きアニメーション制作アプリ。
- Official site: <https://niarim.miranima-studio.com/>
- Google Play: <https://play.google.com/store/apps/details?id=com.niarim.niarim>
- Microsoft Store: <https://apps.microsoft.com/detail/9N1M29B6ZLPQ>

## Business and contact information

- 屋号：MIRANIMA（ミラニマ）
- 事業形態：個人事業
- 一般・ビジネス窓口：contact@miranima-studio.com
- NIARIMサポート：support@miranima-studio.com
- 代表者・所在地・電話番号：ご請求があった場合は、遅滞なく開示する旨を掲載しています。
- NIARIM Premiumの特定商取引法に基づく表記：<https://niarim.miranima-studio.com/tokushoho/>

## Languages

NIARIM公式サイトと同じ7言語に対応しています：日本語（/）・English（/en/）・Español（/es/）・Français（/fr/）・한국어（/ko/）・简体中文（/zh-hans/）・繁體中文（/zh-hant/）。

各言語のページは、1つのテンプレートと言語ごとの文言ファイルから生成します（デプロイ時のビルドは不要で、生成済みのHTMLをそのまま配信します）。

- 文言を直す：`src/locales/<言語>.json` を編集
- 構造を直す：`src/template.html`（404ページは `src/404.html`）を編集
- そのあと必ず実行：

```bash
node tools/build.mjs
```

`index.html`・`404.html`・`en/` などの各言語フォルダ・`sitemap.xml` は生成物なので、直接編集しないでください。
SNS共有画像（`assets/og/<言語>.jpg`）を作り直すときは `node tools/render-og.mjs`（Playwrightが必要）を実行します。

## Development and browser tests

The published site remains static HTML, CSS and JavaScript. Node.js 22 or newer is used only for local build tools and browser tests.

Install the development dependencies and Chromium:

```bash
npm install
npx playwright install chromium
```

Run the site build and Playwright end-to-end tests:

```bash
npm test
```

To run the tests next to another checkout, or with a Chromium that is already installed, set `PORT` (default 4173) and `PLAYWRIGHT_CHROMIUM_EXECUTABLE`:

```bash
PORT=4791 PLAYWRIGHT_CHROMIUM_EXECUTABLE=/path/to/chromium npm test
```

The test suite checks all seven language pages, the main navigation links and mobile navigation, that the site's own images load and nothing scrolls sideways at 320px, that the Google Play badge is in the page language, that ARIA references exist, that the social preview images are complete, and that the self-hosted font files cover every character on each page (and nothing is loaded from Google Fonts).

When the page text changes, `npm run build` cuts new font files. The first time, it downloads the original fonts (about 130 MB, pinned by commit and SHA-256) into `.cache/fonts/`. To regenerate the social preview images, run:

```bash
npm run render:og
```

## Project files

- src/template.html — 全言語共通のページ構造（`{{...}}` が文言・設定の差し込み位置）
- src/404.html — 全言語共通の404ページ構造
- src/locales/*.json — 言語ごとの文言・フォント・NIARIM画面の言語設定
- tools/build.mjs — 上記から各言語の index.html / 404.html と sitemap.xml を生成
- tools/fonts.mjs — Webフォントを言語ごとに、その言語のページに出る字だけのWOFF2にして assets/fonts/<言語>/ に書く（見出しの明朝は見出しの字だけ）。元のフォントは google/fonts の固定したコミットから取り、SHA-256で確かめて .cache/fonts/ に置く（コミットしない）。文言が変わらなければ、コミット済みのファイルをそのまま使い、元のフォントもネットワークも要らない
- assets/fonts/ — 自前で配信するWebフォント（SIL Open Font License 1.1）。manifest.json に各ファイルの元のフォントと字、NOTICE.txt と OFL-*.txt に著作権表示とライセンス
- tools/render-og.mjs — 言語ごとのSNS共有画像を生成
- index.html / 404.html / en/ / es/ / fr/ / ko/ / zh-hans/ / zh-hant/ — 生成済みページ（直接編集しない）
- sitemap.xml / robots.txt — 検索エンジン向け（言語別URLの対応関係を含む）
- _headers — Cloudflare Pages用のキャッシュ・セキュリティヘッダー
- tools/minify.mjs — CSS/JSの軽いミニファイ（`tools/build.mjs` が `styles/*.min.css` と `*.min.js` を生成する。見た目・動作は変えない）
- styles/core.css — デザイントークン、言語別のタイポグラフィ、ヘッダー、言語切り替え、モバイルメニュー、フッター
- styles/home.css — Hero / Name / NIARIM / Studio / Contact の各セクションとレスポンシブ
- styles/core.min.css / styles/home.min.css — ビルドで生成する軽量化版（直接編集しない。ページが読むのはこちら）
- script.js — 連絡先の反映、モバイルメニュー、言語切り替え、現在地ナビ、名前の分割モーション、NIARIMリールの位置表示
- flipbook.js — NIARIM欄の再生デモ（サンプル「ボールのバウンド」を1フレームずつ再生）
- site.config.js — official email addresses and URLs（変更後は `node tools/build.mjs` を実行）
- script.min.js / flipbook.min.js / site.config.min.js — ビルドで生成する軽量化版（直接編集しない）
- assets/favicon.svg / assets/apple-touch-icon.png — 新ロゴの先頭のMを切り出したアイコン（contact-markでも同じSVGを使用）
- assets/og/*.jpg — 言語ごとのSNS共有画像（1200×630）
- DESIGN_BRIEF.md — design rationale and content accuracy rules

## Git workflow

- main はプロジェクト概要（README）を置くブランチとして維持します。
- Webサイト本体の実装・更新は dev_branch で行います。

## Design and content policy

- MIRANIMAは屋号・ブランド名として扱い、個人名や個人の活動名のように表記しません。
- MIRANIMAのBig Popのロゴの色と、NIARIMアプリのコーラルピンクは、用途を分けて使用します（色の決まりは DESIGN_BRIEF.md）。
- NIARIM紹介には公式サイトで使用している実際のアプリ画面を使い、架空の画面モックは作りません。
- Bite / のぞいてクレーン！からは「プロダクトの性格に応じて見せ方を変える」という考え方だけを参考にし、文章・イラスト・レイアウトを流用しません。
- 機能・販売状況・法的情報は確認できた事実だけを記載します。

## Before publishing

1. Copy, product status, legal information and outbound links match the latest details.
2. miranima-studio.com DNS points to the hosting provider and HTTPS is enabled.
3. The NIARIM official-site screenshot URLs remain available. If they change, update the corresponding image paths and verify all three images on desktop and mobile.
4. Review page rendering at desktop, tablet and smartphone widths (320px以上), keyboard navigation, image alternatives and reduced-motion settings.
