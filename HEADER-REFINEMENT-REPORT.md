# Header Refinement Report — Phase 01.5

## Confirmed root cause of the initial black background

The flash was **not** caused by a missing glass class after `DOMContentLoaded`.

Server-rendered CSS included this rule:

```css
body:not(.js) .site-header {
  position: relative;
  background: #171a17;
}
```

`assets/js/main.js` only adds `document.body.classList.add('js')` after the module loads. Until then:

1. The header painted as a **solid `#171a17` bar**.
2. Positioning switched from `relative` → `fixed` once `.js` appeared.
3. The gradient / transparent treatment then applied — producing a black → transparent flash and a layout jump.

JavaScript-disabled browsing intentionally used that solid bar so the mobile nav could expand without a toggle. That progressive-enhancement path conflicted with the cinematic first paint.

## Previous vs updated architecture

| Aspect | Before | After |
| --- | --- | --- |
| Shape | Full-bleed top bar | Centered floating shell with horizontal inset |
| First paint | Solid black via `body:not(.js)` | Glass hero theme in static CSS |
| Theme API | `header.classList.is-light` | `data-header-theme="hero\|split\|light"` |
| Background | Gradient `::before` or solid paper | Translucent glass + `backdrop-filter` |
| Pointer hit area | Full viewport width strip | Only `.header-shell` / open menu (`pointer-events`) |
| No-JS mobile | Solid black expanded bar | Same floating glass; nav revealed inline |

## Final glass design settings

Configured as CSS tokens on `:root`:

| Token | Desktop default |
| --- | --- |
| `--header-height` | `70px` |
| `--header-top` | `18px` |
| `--header-inset` | `48px` |
| `--header-radius` | `22px` |
| `--header-blur` | `20px` |
| `--header-dark-bg` | `rgba(15, 17, 16, 0.12)` |
| `--header-dark-bg-strong` | `rgba(15, 17, 16, 0.22)` (split) |
| `--header-dark-border` | `rgba(255, 255, 255, 0.18)` |
| `--header-light-bg` | `rgba(250, 249, 246, 0.78)` |
| `--header-light-border` | `rgba(20, 20, 20, 0.10)` |
| `--header-transition` | `300ms` |
| `--header` | `calc(top + height)` for hero/portfolio spacing |

Fallback when `backdrop-filter` is unsupported: stronger tinted fills (`--header-fallback-dark` / `--header-fallback-light`).

## Header theme state management

- Markup default: `data-header-theme="hero"` (correct before JS).
- `assets/js/header.js` exposes `setTheme`, `setThemeFromProgress`, and compatibility `setLight`.
- `HeroController` drives themes from the **existing** scroll progress (no second timeline):
  - **hero** — early fullscreen / Flip Tiles
  - **split** — panel separation & 3D rotation (`p ≥ 0.14`)
  - **light** — portfolio / paper stage (`p ≥ 0.78`)
- Hysteresis avoids flicker at stage boundaries.
- Theme transitions animate colour / background / border only — not position, width, or height.

## Initial rendering fix

1. Removed the solid-black `body:not(.js) .site-header` treatment.
2. Made floating glass the default CSS for all first paints.
3. Wrapped content in `.header-shell` so blur applies behind chrome only.
4. Kept `body.js` for other progressive enhancements; header appearance no longer depends on it.
5. No-JS path still exposes navigation without the hamburger, without reverting to a black bar.
6. No loader, no `setTimeout`, no hiding the header until JS finishes.

## Responsive behaviour

- **≤800px:** inset ~14px, height 56px, radius 18px; logo left; CTA + menu toggle right; glass dropdown panel.
- **Compact motion mode:** slightly smaller shell tokens; hero padding still uses `--header`.
- Touch targets kept at ≥44px where practical; Escape / outside click / link select still close the menu.
- Floating header reserve (`headerReserve()`) feeds portfolio geometry so the sticky hero stage is unchanged in spirit.

## Modified files

| File | Change |
| --- | --- |
| `components/header.php` | `data-header-theme="hero"`, `.header-shell`, `nav-external` |
| `assets/css/main.css` | Glass tokens, floating layout, themes, mobile menu, no-JS |
| `assets/js/header.js` | Theme API + hysteresis |
| `assets/js/hero-controller.js` | `headerReserve()`, `setThemeFromProgress` |
| `tests/glass-header.py` | New initial-paint / theme / no-JS regression |
| `tests/browser-smoke.py` | Light-theme CTA colour assertion updated |
| `HEADER-REFINEMENT-REPORT.md` | This report |
| `production-partners-phase01.5-glass-header.patch` | Patch of this phase |

Hero animation sequences, Flip Tiles, and scroll-split motion were not redesigned.

## Before-and-after screenshots

Captured under `tests/artifacts/glass-header/`:

| Shot | Meaning |
| --- | --- |
| `chromium-01-before-js.png` | JS disabled — already floating glass |
| `chromium-02-after-js.png` | After module init — same geometry |
| `chromium-03-theme-split.png` | Split theme during rotation stage |
| `chromium-04-theme-light.png` | Light theme on portfolio |
| `chromium-05-mobile-menu.png` | Mobile glass menu open |
| `chromium-06-no-js.png` | No-JS usable header |
| Equivalent `firefox-*` / `webkit-*` sets | Cross-engine |

Computed first-paint sample (Chromium): `left: 48px`, `width: 1344`, `radius: 22px`, `shellBg: rgba(15,17,16,0.12)`, `blur(20px)` — identical before and after JS aside from `body.js`.

## Browser testing results

| Suite | Result |
| --- | --- |
| `tests/glass-header.py` (Chromium, Firefox, WebKit) | PASS |
| `tests/browser-smoke.py` with `BASE_URL` | PASS |
| Cold / no-JS first paint | Glass, not `#171a17` |
| Theme hero → split → light → reverse | PASS |
| Mobile menu open / Escape | PASS |
| Reduced motion | Glass retained |
| Flip Tiles coverage still increases on pointer move | PASS (smoke) |

Not claimed: pixel-perfect backdrop blur parity on every GPU; continuous blur animation during scroll (intentionally avoided).

## Remaining limitations

- Backdrop-filter quality varies by GPU / Firefox; opaque fallbacks cover unsupported engines.
- Very wide viewports cap the shell at `max-width: 1600px`.
- Optional logo image still uses `filter: brightness(0)` in the light theme when a single asset is configured.
- Desktop smoke still samples some mid-scroll positions with short waits; theme/header assertions use settled portfolio state.
- Phase 01.4 report/patch deliverables are separate from this phase if not already present in the tree.
