# MIRANIMA Website — Design Brief

## Purpose
MIRANIMA is the trade name / brand behind creator-focused software. The site should explain what the name means, what kind of tools are being made, and where to contact the operator. It is not a generic SaaS landing page and should not read like an AI-generated company manifesto.

## Brand meaning
- **MIRROR + ANIMA** — a mirror-like tool that reflects the creator's inner image, sensibility and intent.
- **MIRAI + ANIMATION** — helping people who make animation and new forms of expression shape what comes next.
- Core thought: the tool should adapt to the maker's expression, not make the maker adapt to the tool.

## Visual direction
The visual language is editorial, led by the Big Pop wordmark:
- Warm ivory paper (#fffdf8; raised #fff9ef), deep navy ink (#26334d), hairline borders (#e9dfd1) and generous but controlled margins.
- Japanese headlines use Shippori Mincho; body copy uses Noto Sans JP; English labels use DM Sans.
- The brand colours are the colours of the Big Pop wordmark: blue #4381f5, cyan #31c7c1, yellow #ffd83f, orange #ff9848, coral #ff665f, pink #ef70b8 and violet #8973ec. Outside the wordmark they appear in small, precise details (the label rule, section numbers, the mirror axis of the name diagram, menu rules) and as soft tints in a few section backgrounds. They are not used as large flat fills behind body text. The contact section and the footer are both solid deep navy #26334d, not gradients: the contact section was changed from a deep blue-to-violet gradient to the same solid navy as the footer during the AI-smell cleanup (2026-12-03), because the gradient read as a generic AI-template gloss. Yellow text on the solid navy reaches 9.1:1 and white body text 12.6:1.
- Text and buttons use deeper versions of the same hues, which reach WCAG 2.2 AA on every surface they sit on: blue ink #2662d3 (links, labels and the main buttons; white text on it is 5.6:1), coral ink #ca3333 (section numbers). The main button hover is deep blue #1d4fb0 (white text on it is 7.5:1), not violet: the violet token #7962d9 is still defined but no longer used for hover, also changed during the AI-smell cleanup (2026-12-03). Supporting text uses muted #5e6b83 (4.7:1 or more on every light surface). The bright wordmark colours are never used for small text on paper; yellow is used for text only on the deep contact blue, where it reaches 4.7:1.
- Buttons are rounded pills with a short solid shadow, and they press down onto it when clicked.
- The hero is led by the full Big Pop wordmark and concise brand copy; it does not include an interactive mirror illustration or decorative placeholder panel.
- Layout rhythm comes from editorial type hierarchy, aligned baselines, short section labels and deliberate rules rather than a repeated set of rounded cards.
- No unnecessary hover or motion. Motion must communicate an actual action or state.
- Motion is limited to two places, each showing something real: the name parting into its two readings and the NIARIM playback demo. Both stop off-screen and respect reduced-motion preferences.
- The favicon and contact mark use the first M cropped from the current Big Pop wordmark, with the overlapping cube; both use the same SVG icon.
- Minimum sizes: body 15–16px, labels 12px. Japanese headings break by phrase (word-break: auto-phrase) and short paragraphs are balanced so no line ends with a stranded 「す。」.

## Product distinction
MIRANIMA and NIARIM must not share one undifferentiated color system:
- MIRANIMA is the parent brand. Its Big Pop wordmark and the colours drawn from it identify the studio.
- NIARIM is the hand-drawn animation app. Its product area can use the app's coral accent (#FF5C7A; #b8304d for text) on a pale pink paper (#f8f1ed), but only within the product presentation.

## NIARIM presentation
- Show real NIARIM application captures hosted by the official NIARIM website: canvas, onion-skin and timeline (each language page uses the capture in its own language, e.g. canvas-en.webp). canvas replaced layers because it shows the actual drawing screen and the same ball sample as the playback demo.
- Explain a real creation sequence: drawing on the canvas, checking motion with onion skin, and arranging work in the timeline.
- The playback demo plays the "ball bounce" sample one frame at a time (8 frames, 8 fps) with an onion-skin toggle. Its frames are the ones the NIARIM official site uses for its own demo; the same sample appears in the real timeline capture. If an animation exported from the app becomes available, it can replace this demo.
- Do not invent interface screens, feature claims, platform availability or status.
- NIARIM is an Android and Windows hand-drawn animation app. The official site, Google Play and Microsoft Store links are provided.
- These reference principles were informed by studying how the supplied Bite and Peek & Claw pages make different products feel distinct. Do not reproduce their copy, illustrations, layouts, logos, or exact effects. Borrow only the general principle that the content and visual language should grow from the product itself.

## Information architecture
1. Hero — the brand's concrete point of view: the tool should not dictate expression.
2. Name — the two meanings behind MIRANIMA.
3. First product — NIARIM, presented through actual app screens and the sequence of creating an animation.
4. Studio — trade name, business form, statutory information link and contact addresses.
5. Contact — direct mail destinations.

Avoid duplicate manifesto / about / philosophy sections that repeat the same message.

## Accuracy and legal rules
- MIRANIMA is a trade name / brand, not the operator's personal name. Use 屋号：MIRANIMA（ミラニマ）.
- Business form is 個人事業.
- Do not invent the representative name, address or telephone number. The site states that they are disclosed without delay upon request, following the operator's supplied policy.
- Keep the NIARIM Premium statutory disclosure link. Explain that it relates to NIARIM Premium's sales terms.
- General inquiries: contact@miranima-studio.com.
- NIARIM support: support@miranima-studio.com.

## Languages
- Same seven languages as the NIARIM official site: ja (root), en, es, fr, ko, zh-Hans, zh-Hant. Use NIARIM's own terminology for each language (onion skin, timeline, frames, the Specified Commercial Transactions Act notice).
- Headlines use Shippori Mincho for Japanese and Latin scripts, Noto Serif KR / SC / TC for Korean and Chinese; body text uses Noto Sans JP / KR / SC / TC, or DM Sans for Latin scripts.
- Legal facts stay identical across languages: trade name MIRANIMA (ミラニマ), sole proprietorship, disclosure on request, and the NIARIM Premium notice link (opened in the same language).

## Implementation
- Static HTML, CSS and vanilla JavaScript; no runtime framework and no build step at deploy time.
- Pages are generated from src/template.html, src/404.html and src/locales/*.json by `node tools/build.mjs`; the generated HTML is committed. Never edit the generated index.html / 404.html / language folders directly.
- styles/core.css holds tokens, per-language typography, header, language switcher, menu and footer; styles/home.css holds the sections and responsive rules.
- script.js applies site.config.js addresses, the mobile menu, language switcher, current-section navigation, the name motion and the NIARIM reel indicator. flipbook.js runs the playback demo.
- Web fonts are served from this site (assets/fonts/, SIL Open Font License; notices in assets/fonts/NOTICE.txt). Each language gets its own WOFF2 files cut down to the characters its pages show (tools/build.mjs, tools/fonts.mjs; a browser test checks every character on the page against the files). They load without blocking first paint, and size-matched local fallback faces keep the swap from moving the layout.
- NIARIM screenshots load from its official site, so no duplicate copies are stored in this repository.
- dev_branch is the implementation branch. Keep main as the lightweight repository landing branch.

## 2026-12-18 reference-level renewal

At the owner's direction both sites were raised toward the hare-onna.jp
level by translating principles, never assets or copy: the Big Pop
wordmark dominates a saturated sky-paper hero, headings are a two-layer
pair (huge English ghost word + Japanese title, section number as a frame
cell with the pink current-frame dot shared with NIARIM), each section is
its own background world, the studio half carries a large band of real
NIARIM frames with onion-skin overlap over a timeline ruler, and the nav
is a white pill. Navy/ivory keeps the parent grade; NIARIM pink appears
as the kinship mark. The NIARIM button is pink #ff5c7a with white text.
