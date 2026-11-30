# Phase 07.1.1 — Compact partnership and vector brand motion

- Reduced only the Why Partner / How We Work junction padding to 16–32px on each side.
- Compact partnership panel, shorter connector, smaller vertical rhythm and height-sensitive desktop rules. No fixed height or clipping; short viewports can still scroll.
- Mobile/tablet benefits use native horizontal scrolling with visible thin scrollbar, keyboard focus and proximity snapping; desktop remains three columns.
- Replaced the generic production icon and default header wordmark with a single transparent SVG master traced from the supplied raster: frame, maple leaf, pencil and custom outlined letters including Inc. No embedded raster or font. It is a close manual reconstruction, not the official source vector; gradients and curves are approximations. Dark surfaces use a light contrast variant preserving the red leaf. Existing optional custom header media override remains supported.
- Shared PHP helper namespaces gradient IDs per instance. Header drawing and diagram drawing use finite CSS animations. The diagram's logo/studio icons draw before the connection signals, followed by a full-result scan behind the text, border emphasis and checkmark. Respects reduced motion and the existing motion preference.
- Previous process copy, artwork, animation, hero engine and CTA destination unchanged. No additional JS loops or dependencies. No merge/deploy.
- Verification: SVG parsed locally and file hash matched the staged blob; source integration and CSS brace balance checked. Additional Node assertions and isolated browser regression tests supplied; full execution of the checkout's tests is still required.

```
php -l components/icons.php
php -l components/header.php
php -l components/partnership.php
php -l index.php
node --test tests/partnership.test.mjs
python tests/partnership-isolated.py
```
