# CLAUDE.md

Before UI work, read README.md, DESIGN_BRIEF.md, docs/ui/MATERIAL_DESIGN_3_ADOPTION.md and the local material-design-3-ui Skill. Preserve brand identity, factual/legal/contact accuracy and static implementation; no unrequested redesign.

## MIRANIMA web constraints
`DESIGN_BRIEF.md` is the brand source of truth. Keep the editorial premium studio identity, warm paper, dark ink, purposeful typography, the Big Pop wordmark colours used only in small, precise details, and the mirror motif. Apply M3 semantics and accessibility/responsive practices selectively; plain editorial layout is often preferable to component/card patterns. Do not create generic SaaS layouts, repeated cards, default Material-purple styling, filler copy, meaningless decorations, or AI-template aesthetics. Preserve legal/contact/product accuracy and the static HTML/CSS/JS architecture. See `docs/ui/MATERIAL_DESIGN_3_ADOPTION.md`.

## Generated pages
The site has seven language versions generated from `src/template.html`, `src/404.html` and `src/locales/*.json`. Edit those files (never the generated `index.html`, `404.html` or language folders), then run `node tools/build.mjs`.

## Scrolltide AI Studio skill

For scroll-driven website scenes, scrollytelling, or desktop/mobile checkpoint visual QA, use the
local `.claude/skills/scrolltide-ai-studio/SKILL.md` and its `project-rules.md`. This is an optional
technique and QA toolkit: the repository's own design brief, architecture, and user instructions
remain authoritative. Do not add scroll animation to pages that do not need it.
