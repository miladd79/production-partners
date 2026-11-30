# Phase 08 — Trust, earned. | Testimonials

## Scope and design
- Insert immediately after `components/how-we-work.php` and before `</main>`.
- Custom, locally stored data only; no Google Places API, third-party widget, external font dependency, tracking or scroll interception.
- Existing site design tokens, Space Grotesk display and Manrope body from the repository. Shared content rail, 1360px maximum, 12px corners, red accents, green summary surface, native light/dark theme.
- Desktop content width >= 1000px: 26% summary and 74% review region (minus 14px gap), four cards (2×2) per page. Content width 540–999px: compact summary above two cards. Content width < 540px: one card per page. Breakpoints are container widths, not viewport widths.
- Review font 14–15.5px desktop / 15px phone. Actual complete names, excerpts, six supplied or cropped Google avatars; initials for Sue and Mehr. Theme labels are editorial, not part of quoted text. Relative dates retained in config as captured, not presented as live dates.
- Eight real 5-star reviews from user-supplied screenshots. Excerpts are complete sentences copied from the original, whitespace normalized. The eight cards are **not** a representative sample of all Google reviews. The initial rating shows the average of these eight, with explicit featured-review attribution. To display the overall Google rating and review count, confirm the live profile and set both `aggregate_rating` and `aggregate_count` in `config/testimonials.php`. The previously mentioned 18 is not confirmed by the supplied screenshots. Do not claim Google verified the reviews or the authors' identities. Confirm permission to republish reviews and avatars before public release; keep the linked original profile accessible. No fabricated review, author, company, job title, date, or rating.
- Page arrows, eight-topic index, keyboard arrows / Home / End, passive horizontal touch swipe. Selecting a topic highlights the corresponding card and opens its page. No autoplay, no looping, no wheel handler, no scroll lock. Without JS, all eight reviews remain visible and controls stay hidden.
- All pages share grid slots. Inactive cards remain part of intrinsic sizing but are hidden, inert and excluded from accessibility tree. Thus height remains stable across page changes at a given width, without truncating long reviewer names or clamping quote text. Resize preserves selected review.
- Counter 0.0 → final rating over 1050ms on first visibility; sequential star reveal (550ms + 100ms stagger), subtle star glow wave every ~9s while visible. Page transition 350ms. Honor `prefers-reduced-motion` and site `data-motion=off`; stop sparkle/score work offscreen or when document hidden. Static final rating available without JS.

## Files
- `config/testimonials.php` — manual rating configuration and eight reviews.
- `components/testimonials.php` — escaped, server-rendered HTML.
- `assets/css/testimonials.css` — scoped styles (`pp-ts-*`).
- `assets/js/testimonials.js` — progressive enhancement, no dependencies.
- `assets/media/testimonials/*.webp` — six local avatars derived from supplied images.
- `tests/testimonials.test.mjs` — pagination/range unit tests.
- `index.php` — three additive integration lines, no existing line removed.

## Apply on Windows
Base checked against remote branch `feature/phase07-how-we-work`, commit `524f850c2969bf72be3ddec44d5dcc908a5e8346`; actual `index.php` blob `b06f0b1f189f991af88fb8be99f004355e801db6`. The three integration contexts are from that source. Patch includes binary WebP additions; use Git, not a text-only patch editor.

```powershell
cd "D:\code project\production-partners"
git status --short
git apply --check "$HOME\Downloads\production-partners-phase08-testimonials.patch"
# Proceed only if check succeeds.
git apply "$HOME\Downloads\production-partners-phase08-testimonials.patch"
git diff --check
php -l index.php
php -l config/testimonials.php
php -l components/testimonials.php
node --test tests/testimonials.test.mjs
```

Manual alternative: copy the `config`, `components`, `assets` and `tests` files from the source ZIP into matching project folders. Add `<link rel="stylesheet" href="assets/css/testimonials.css">` after brand-logo.css, `<script type="module" src="assets/js/testimonials.js"></script>` after partnership.js and `<?php require __DIR__.'/components/testimonials.php'; ?>` after how-we-work.php. Do not replace the existing `index.php` or `package.json`.

## Verification
- PHP syntax of new component/config; JS syntax; Node unit tests 4/4.
- Standalone preview rendered from actual PHP component and actual new CSS/JS, with six embedded local image assets; Chromium browser fixture via set_content (file navigation blocked by environment policy), 9 viewport widths: 320, 390, 540, 768, 820, 1024, 1280, 1440, 1920. Tested all eight topic buttons, stable section height, no horizontal document overflow, arrows, theme switching, keyboard, viewport changes, simulated horizontal/vertical touch sequences, no JS fallback and reduced motion. Preview fonts are fallback when site fonts not installed; production uses existing site fonts.
- Full repository not cloned in the sandbox; GitHub read access confirmed index and relevant CSS. No live PHP app integration test, physical touch/trackpad, Safari or Firefox verification, or deployment. Patch apply tested against reconstructed index contexts, not full checkout. Run local full-site regression and inspect both themes before committing. No GitHub writes, commit or deploy performed.
