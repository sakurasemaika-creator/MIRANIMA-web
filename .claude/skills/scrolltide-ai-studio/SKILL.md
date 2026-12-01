---
name: scrolltide-ai-studio
description: Build or improve scroll-driven website experiences such as pinned scroll films, layered parallax, self-drawing paths, sideways reels and motion-led heroes; also visually check website changes at desktop and mobile scroll checkpoints. Use for scrollytelling, scroll animation, motion-led redesigns, or when checkpoint screenshots will improve website QA.
---

# Scrolltide AI Studio

This skill provides working vanilla-JavaScript patterns, measured motion/style guidance, and a
Playwright checkpoint screenshot script for website work.

## Repository rules take priority

Before changing a site, read `project-rules.md` and the repository's `AGENTS.md`, `CLAUDE.md`,
design brief, and relevant source files. The user's current request and repository-specific product,
brand, architecture, localization, accessibility, and deployment rules outrank this skill.

This is not a mandate to add scroll animation to every page. Use scroll-driven motion only when the
user asks for it or when it directly supports the page's purpose. For ordinary content, navigation,
form, or product-page changes, preserve the existing interaction model and use the checkpoint script
only when it adds useful validation.

This installation includes only MIT-licensed instructions, patterns, style references, checks,
handoff notes, and the screenshot script. It deliberately excludes Scrolltide's separately licensed
`library/*.md` template sources and their assets. Do not recreate, copy, or redistribute those
library builds from this installation.

Read only what the task needs: `project-rules.md` → repository instructions and design source of
truth → this file → relevant sections in `references.md` → the checkpoint script when visual QA is
needed.

## 1. Settle the brief

Decide briefly:

- **Purpose and audience:** what this page or section needs to communicate and to whom.
- **Motion moment:** only when scroll-driven motion is requested or appropriate, name the one action
  scrolling performs (for example, a camera move, scene separation, route drawing, or frame sequence).
- **Mood and visual constraints:** take these from the user's brief and the repository's design
  system, not from generic templates.
- **Scope:** change only the requested page, section, or component.

Ask only for information that is genuinely necessary. Do not invent prices, reviews, user counts,
product capabilities, or factual claims. If the page does not need a scroll moment, do not invent one.

## 2. Choose a pattern

Inspect the existing implementation first, then use the pattern index in `references.md` to select
the smallest matching pattern:

- Scroll engine for one loop, pinned stages, and progress windows.
- Frame-sequence film for a sequence scrubbed by scroll.
- Layered stage for parallax layers cut from one composition.
- Self-drawing path for a route or path that draws itself.
- Sideways reel for a horizontal sequence.
- Typography/readout, reveal, or video-hero patterns for smaller effects.

Prefer adapting the current site's implementation over introducing another framework or animation
library. Use one scroll engine per page. If the site already uses a scroll loop, Lenis, or another
animation system, integrate with it rather than creating a competing loop.

## 3. Work inside the existing project

- Keep the repository's existing framework, static-site structure, build scripts, directory
  conventions, and deployment setup. Do not scaffold a new Vite/React app inside an existing site.
- Find the authoritative source files before editing. Follow generated-file and localization rules;
  do not edit generated output when the repository requires editing source templates or dictionaries.
- Make the smallest change that achieves the requested result. Keep scroll calculations out of
  framework state when the existing architecture supports a direct scroll loop.
- Respect reduced motion, touch devices, keyboard access, visible focus, semantic HTML, and image alt
  text.
- Download approved media into the repository's own asset tree. Do not add hotlinked third-party
  assets or source-library download URLs to production code.
- Do not add packages or change build tooling merely to install this skill. Add or use Playwright
  only when screenshot validation is actually needed and consistent with the repository's tooling.

## 4. Keep the site's identity

Preserve the repository's own design brief, color tokens, typography, layout conventions, voice, and
component patterns. The Scrolltide house-style reference is optional material, not a replacement
design system. Use it only where it does not conflict with the project's identity or the user's
explicit direction.

When a visual treatment is requested, keep a clear hierarchy and one dominant motion idea per
viewport, ensure the media works on landscape and portrait screens, keep text readable, and provide
a reduced-motion experience with the important information still visible. Avoid adding decorative
glows, gradients, panels, or repeated cards just because an example uses them. Do not alter unrelated
copy, legal text, localization keys, product claims, or navigation.

## 5. Check the whole page

When visual validation is relevant, follow the checkpoint QA checks in `references.md`:

1. Run the existing project using its documented dev or preview command.
2. Run `scripts/scrollshot.mjs` at desktop and mobile widths, including reduced motion when practical.
3. Open and inspect the screenshots at each checkpoint; do not rely on the JSON report alone.
4. Fix broken assets, console/runtime errors, horizontal overflow, unreadable text, missing motion
   states, and reduced-motion regressions.
5. Re-run the screenshots after fixes.

The script uses the project's installed Playwright. If Playwright is not installed, follow the
project's dependency policy before adding it. If a browser cannot be launched, say so and do not
claim a visual check was completed.

## 6. Hand over

Report the files changed, pattern used, commands and actual results, desktop/mobile/reduced-motion
checkpoints visually inspected, and anything that could not be checked.

## Other requests

- **Improve this page:** inspect the existing page and identify the most important structural, motion,
  or responsive weakness before editing.
- **Add a section:** reuse the site's own tokens, typography, and interactions; use a single relevant
  pattern only if it helps the content.
- **Make it move on scroll:** define the motion in one sentence, adapt one pattern, check desktop and
  mobile checkpoints, and preserve reduced motion.
- **Write a prompt for another builder:** use the handoff guide in `references.md` and derive the
  prompt from the actual project files. Do not include unlicensed template source.
