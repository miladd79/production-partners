# Typography & Icon System Report — Phase 01.7

## Final font selection

| Role | Family | Files |
| --- | --- | --- |
| Display / headings | **Space Grotesk** variable | `assets/fonts/SpaceGrotesk-Variable.woff2` |
| Body / UI | **Manrope** variable | `assets/fonts/Manrope-Variable.woff2` |

Brand lockup (`iasidea.`) keeps its own Arial/Helvetica letterforms — not restyled with the new families.

## Font installation and licensing

- Downloaded variable Latin WOFF2 builds (Fontsource packages mirroring Google Fonts OFL distributions).
- Self-hosted only — **no Google Fonts CDN** at runtime.
- `@font-face` in `assets/css/fonts.css` with `font-display: swap` and weight ranges:
  - Space Grotesk: `300 700`
  - Manrope: `200 800`
- Critical fonts preloaded in `index.php`.
- Licenses preserved: `assets/fonts/OFL-SpaceGrotesk.txt`, `assets/fonts/OFL-Manrope.txt` (SIL Open Font License 1.1).

## Typography tokens

Defined on `:root` in `assets/css/main.css`:

- `--font-display`, `--font-body`
- `--hero-title-weight` (400), `--hero-emphasis-weight` (700)
- `--hero-title-tracking` (−0.035em), `--hero-title-leading` (1.04)
- `--hero-emphasis-scale` (1.08 desktop / lower in compact)
- `--body-weight`, `--nav-weight`, `--button-weight`, `--eyebrow-weight`, `--eyebrow-tracking`
- `--hero-description-width` (520px)
- Fluid `--hero-title-size` using `clamp` + `min(vw, svh)` for width/height awareness

## Responsive headline

- Semantic `h1#hero-title` with three `.hero-line` / `.hero-line-inner` wrappers.
- Lines 1–2: weight 400, soft off-white.
- Line 3: weight 700, brighter white, ~6–8% larger via `--hero-emphasis-scale`.
- Compact / mobile / short-landscape modes adjust clamp ranges without CSS `transform: scale` on text.
- Fonts.ready triggers `hero.scheduleRefresh()` so geometry updates after swap without resetting scroll progress.

## Glass eyebrow

- Pill: translucent fill, 1px border, `blur(12px)`, `border-radius: 999px`.
- Left motif: custom 2×2 SVG tiles (`pp_icon('tiles')`) referencing Flip Tiles / four-panel split.
- Copy unchanged; wraps on narrow screens; `pointer-events: none` so Flip Tiles remain interactive.

## Custom SVG icon system

`components/icons.php` → `pp_icon($name, $attrs)` allowlist:

| Name | Use |
| --- | --- |
| `arrow-diagonal` | Primary CTA, Let's Talk, card arrows |
| `arrow-down` | Explore Our Work, Scroll to explore |
| `arrow-forward` | Reserved |
| `arrow-prev` | Reserved for viewer |
| `external` | Main Website |
| `menu` / `close` | Mobile toggle + dialog close |
| `tiles` | Eyebrow signature motif |

Stroke icons: `0 0 24 24`, stroke 1.5, round caps/joins, `currentColor`. Decorative icons are `aria-hidden`.

## CTA design

- Primary: warm off-white pill, Manrope ~650, circular icon well, diagonal SVG; hover darkens icon well and nudges arrow (~2px).
- Secondary: text link + underline grow + downward arrow nudge (~3px).
- Header CTA uses the same icon language at compact size.

## Entrance animation

`assets/js/hero-entrance.js`:

1. Eyebrow fade/rise  
2–4. Line-mask reveal (`yPercent` 105 → 0, stagger 0.13s, ~0.9s, `power3.out`)  
5. Description  
6. CTA group  
7. Meta  

Scroll immediately finishes the timeline so scroll-driven exits win. Reduced motion / no GSAP / mid-scroll skip entrance. Nested line wrappers avoid conflicting with `#hero-content` scroll opacity/transform.

## Modified files

| Path | Change |
| --- | --- |
| `assets/fonts/*` | WOFF2 + OFL texts |
| `assets/css/fonts.css` | `@font-face` |
| `assets/css/main.css` | Tokens, hero UI, CTAs, icons |
| `assets/js/hero-entrance.js` | Line-mask entrance |
| `assets/js/main.js` | Wire entrance + fonts.ready refresh |
| `components/icons.php` | Icon helper |
| `components/hero.php` / `header.php` | Markup |
| `index.php` | Preloads, require icons, next-section CTA |
| `tests/typography-icons.py` | Regression |
| `tests/browser-smoke.py` | Include entrance module for inline mode |
| `TYPOGRAPHY-AND-ICON-SYSTEM-REPORT.md` | This report |
| `production-partners-phase01.7-typography-icons.patch` | Patch |

Hero motion architecture (Flip Tiles, split cards, glass header, scroll reset) was not rewritten.

## Before-and-after screenshots

Under `tests/artifacts/typography-icons/`:

- `*-desktop-1440-hero.png`, `*-laptop-1366-hero.png`, `*-compact-height-hero.png`
- `*-tablet-hero.png`, `*-mobile-hero.png`, `*-narrow-hero.png`
- `*-cta-hover.png`, `*-portfolio-light-header.png`, `*-reduced.png`, `*-mobile-menu.png`

## Browser test results

| Suite | Result |
| --- | --- |
| `tests/typography-icons.py` Chromium / Firefox / WebKit | PASS |
| `tests/browser-smoke.py` | PASS |

Verified: Space Grotesk on H1, Manrope on body/nav, emphasis weight/scale, glass pill + tiles motif, SVG icons on CTAs/header/menu, no horizontal overflow across listed viewports, Flip Tiles coverage still increases, light header on portfolio.

Not claimed: full WCAG lab audit with contrast meter on every photograph frame; Safari macOS device lab beyond WebKit Playwright.

## Remaining limitations

- Latin WOFF2 subset only (sufficient for current EN-CA copy).
- Variable-font rendering differs slightly by engine.
- Optional metric overrides (`ascent-override` etc.) not applied — `fonts.ready` refresh covers geometry instead.
- Continuous scroll-arrow nudge is disabled under `prefers-reduced-motion`.
