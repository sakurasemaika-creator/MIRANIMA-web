# MIRANIMA-web integration

## Source-of-truth order
1. The user's current request.
2. Root `AGENTS.md`, `CLAUDE.md`, `DESIGN_BRIEF.md`, and applicable UI adoption documentation.
3. Existing components, tokens, content, and localization structure.
4. This skill's generic patterns and optional house-style reference.

## Project constraints
- Preserve the premium editorial studio identity: warm paper, dark ink, purposeful typography,
  the Big Pop wordmark colours used only in small, precise details, and the mirror motif.
- Use Material Design 3 semantics and accessibility selectively; do not turn the site into a generic
  SaaS/card layout.
- Keep the static HTML/CSS/JS architecture.
- The site has seven language versions generated from `src/template.html`, `src/404.html`, and
  `src/locales/*.json`. Edit source files, not generated root or language output pages; run
  `node tools/build.mjs` after source edits.
- Preserve product, legal, contact, and pricing accuracy. Do not introduce claims or visual sections
  the user did not ask for.

## Applying this skill
- Use scroll patterns only where the requested experience benefits from scroll-driven movement. Do
  not impose a Scrolltide visual style or add motion to otherwise static content.
- Reuse the site's own fonts, palette, layout rhythm, and interaction conventions. Existing brand
  rules override the house-style reference.
- Before screenshot work, check whether local Playwright and a browser are available. This repository
  currently has no root `package.json`; do not add Node/Playwright tooling solely because the skill
  was installed. Add the minimum project-local tooling only when visual capture is part of the task.
