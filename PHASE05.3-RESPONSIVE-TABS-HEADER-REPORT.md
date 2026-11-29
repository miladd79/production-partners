# Phase 05.3 — Responsive Capability Tabs & Header CTA

## Scope

This phase refines tablet/mobile navigation only. Desktop navigation and the desktop vertical capability list remain unchanged.

## 1. `wp-tabs` on tablet and mobile

- At `<=1024px`, the capability area becomes a single-column layout and the three capability tabs become a horizontal, touch-scrollable rail.
- Cards keep the established icon, title, description and arrow language, but use a compact horizontal card footprint.
- Native horizontal scrolling supports touch/swipe, trackpad and pointer input; scroll snapping settles cards cleanly.
- Scrollbars are visually hidden while the rail remains natively scrollable.
- The phone card width is capped at `276px` and `88%` of the available rail width to reveal the next card as a swipe affordance, without creating page-level horizontal overflow.
- Tablet cards use a `310px` cap.
- ARIA orientation switches between `vertical` on desktop and `horizontal` at `<=1024px`.
- Keyboard navigation follows the active axis: Up/Down on desktop; Left/Right on tablet/mobile. Home/End remain available. Keyboard focus scrolls the active tab into view without moving the page vertically.
- The active tab keeps the existing Canadian-red selection treatment and all panels/sliders retain their existing behavior.

## 2. Header CTA on tablet and mobile

- The desktop `Let's Talk` CTA remains in the header action cluster above `1024px`.
- At `<=1024px`, the desktop CTA is hidden and an equivalent CTA appears as the final item in the expandable navigation menu.
- The menu toggle, theme toggle, logo, glass surface, scroll-dependent header themes and link-close behavior are preserved.
- The tablet breakpoint uses a slightly taller header shell than phone widths.
- On resize to desktop width, an open menu closes and the desktop CTA returns.
- The no-JavaScript fallback keeps navigation and the menu CTA visible inline, with no inaccessible hidden CTA.

## Files changed

- `components/header.php`
- `assets/css/main.css`
- `assets/css/layout-system.css`
- `assets/css/why-partner.css`
- `assets/js/header.js`
- `assets/js/why-partner.js`
- `tests/why-partner.test.mjs`
- `tests/why-partner-copy-isolated.py`
- `tests/phase05.3-responsive-tabs-header.py`

## Validation

- PHP syntax check for `components/header.php`: PASS
- `node --test tests/why-partner.test.mjs`: 4/4 PASS
- `tests/phase05.3-responsive-tabs-header.py`: PASS at 1440, 1024, 820, 768, 390 and 320px; includes horizontal scroll, keyboard navigation, breakpoint resize, CTA placement, no-JS fallback and page-overflow checks.
- `tests/why-partner-isolated.py`: PASS across 7 viewports, both themes, counters, tab switching, slider autoplay/hover/loop and reduced-motion paths.
- `tests/why-partner-refinement-isolated.py`: PASS across 7 viewports.
- `tests/why-partner-copy-isolated.py`: PASS across desktop and mobile after updating the test to bring off-rail tab copy into view before checking its reveal state.
- `tests/design-system-isolated.py`: PASS across 7 viewports and both themes.

Browser validation was performed with Chromium. Firefox, Safari/WebKit and physical-device testing were not run in this environment.

## Installation baseline

Apply this patch after the accepted Phase 05.1 Responsive Viewport and Phase 05.2 Compact Glass patches. This patch does not reapply or replace either previous phase.
