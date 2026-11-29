# Phase 02.8 — Visual harmonization and theme system

Baseline: the supplied `production-partners(2).rar` (Phase 02.7, V6.1 web assets). No media or partner SVG bytes changed. The existing hero video, four-card split and rotation timings, reverse-scroll policy and entrance remain unchanged; gallery destination geometry and radius are updated to the shared rail.

## Design decisions

- Shared editorial rail: max 1360 CSS px, gutters clamp(20px, 4vw, 64px). Sticky gallery heading and final card positions use the same resolved rail. Static gallery, Beyond the Design, final CTA and footer use the same inset. The full-bleed hero and header width are independent.
- Canadian-inspired accent: #D52B1E, depth #861A13 in light, #821D18 in dark; accent text is #A9231B in light and #FF8276 in dark. Preserve the official Mayhew orange-and-white SVG and all photography/video colours.
- Light palette #F3F1EB / #202520; dark palette #171D1A / #F1F2EB. Dark glass uses material-specific SVG gradient stops rather than applying a global filter. Partnership surface and link accents are themed. Dialog, mobile nav, CTA, focus, footer and gallery heading follow the palette.
- Section metadata removes decorative numbering, but gallery card numbers and demo-content notice remain. Gallery gap 12px desktop / 8px mobile, final radius 12px. Mayhew radius 8px, approximately 281px high at 1440px.
- Side word slots share a baseline and responsive size; glass slot is fixed at 82% of the glass width. At 1440px the display font is about 114px (more compact than the old 12.6cqw rule); mobile has a separate optical scale. Longer alternate text is fitted only if necessary. Particle samples read current computed colour. Theme changes during a transition restore the last complete phrase and restart the hold to avoid stale colour particles.
- Theme button: 44px native button, custom SVG orbit/sun/crescent/star transition, aria-pressed and keyboard operation. First visit follows OS colour scheme; explicit choice is stored as `pp-theme` when storage is available. Inline synchronous boot resolves preference before CSS. Theme switch changes header ink and surface atomically so a crossfade cannot make navigation temporarily unreadable. Reduced motion disables icon animation. No new libraries.
- Removed inline Stop text animation. The footer provides Pause/Resume decorative motion, with an additional keyboard skip link. `pp-motion` stores the preference. It suspends particle loops and glass reflection and finishes pending decorative reveals. Existing hero video pause remains independent. Re-enabling resumes material/glass effects, not already completed entry reveals.

## Verification

- Node unit suite: 36/36 passed.
- PHP syntax for index/header/hero/beyond-design and JS syntax for changed modules: passed.
- `tests/design-system-isolated.py`: seven viewport sizes (1920x1080, 1440x900, 1536x705, 1280x550, 768x1024, 390x844, 320x640) tested in Chromium: live theme switch, gallery/BD rails and destination rects, header geometry, alternate phrase bounds, motion pause/resume, mock storage persistence. Screenshot smoke rerun at 1440 and 390 after hiding the keyboard-only skip link. Static/reduced-motion test passed separately (mobile menu, dialog colour, system-dark default, no icon animation).
- `tests/beyond-design-isolated.py`: five viewport passes, reflection and no-JS/reduced-motion fallback.
- `tests/material-typography-isolated.py`: five viewport passes, repeated cycles, real particles, stable geometry, offscreen suspension, global preference.
- `tests/first-paint-stability.py`: five viewport passes, unchanged header/hero geometry during controller init.
- `tests/native-video-isolated.py`: actual V6.1 excerpt, native playback and visible live movement in all four cards, stable canvas backing size.
- `tests/stage-scroll-isolated.py`: wheel and touch forward/reverse stage tests passed.

## Limitations

Browser navigation to localhost was blocked by the test environment (ERR_BLOCKED_BY_ADMINISTRATOR); PHP CLI output and PHP server HTTP 200 via curl were verified, and browser tests used real generated markup, CSS and modules in isolated DOM. Actual-origin storage persistence and cold/warm reload in Chrome on Windows, Safari/Firefox, browser zoom, real device GPU/frame pacing and WCAG conformance require deployment QA. Storage tests used an in-memory stand-in because isolated documents have no normal origin. Gallery images remain the existing demo placeholders. Full theme transition is intentionally atomic for readable UI; only the icon and existing decorative effects animate. No claim of complete WCAG certification.
