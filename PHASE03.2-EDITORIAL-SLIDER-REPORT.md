# Phase 03.2 — Architectural Partnership & Editorial Slider

## Baseline and scope
Reconstructed from `production-partners(3).rar` plus the Phase 03.0 and 03.1 patches. No changes to hero controller, scroll gate, gallery geometry, stack depth, header or theme tokens. The source archive contains no active hero videos or slider photographs. Previous project images were used only in a separate temporary preview environment; none are shipped with this patch.

## Design
- Architectural split: 7/5 grid, fixed photo frame, one column below 768px, shared 1360px content rail. Existing Space Grotesk/Manrope, light/dark tokens, white-label partner logo and link retained.
- Static approved headline: Design the vision. Shape it together. Bring it to life. The original Kinetic Text system supplies line-stack and subtle reveals; structural image reveal added to existing Element Reveal presets. Existing trigger fractions 70%/85% unchanged.
- Glass material signature with compact three-service typography and slanted dividers, continuous reflection suspended outside viewport / on motion preference. WHITE-LABEL PARTNERSHIP moved above official Mayhew SVG.
- Material Typography engine not mounted in this section, retained for future use. Legacy visual primitives and unit tests remain. Its old section-specific browser integration test explicitly skips because that UI is retired.

## Slide discovery and behavior
Place images directly inside `assets/media/slider section/` and reload the PHP page. Case-insensitive extension allowlist: JPG, JPEG, PNG, WebP, AVIF, GIF, BMP, SVG. Natural filename order, URL-encoded names; subfolders, symlinks and non-image files excluded. Static optimized WebP/JPEG recommended. Empty folder shows neutral architectural placeholder; single image does not render navigation. No stock assets or Mayhew project claims. Crop uses object-fit: cover; inspect focal points with actual approved images. Generic alt labels until actual photo descriptions are provided.

5 s visible dwell + 850 ms fade, infinite wrap. Outgoing image fades over a decoded incoming image. A single progress animation drives the hold; near-viewport initialization, next-slide preload, failed image skip. Pause on hover, keyboard focus, document hidden, less than 35% of frame visible, reduced-motion, or global motion preference. An in-flight fade completes on hover, settles instantly if motion is disabled or frame leaves view. Dot navigation remains operable with reduced motion; no arrows. GIF animation itself is not controlled; static stills are recommended. The navigation row reserves its height before JS enhancement.

## QA
- Node suite: 39 tests passed.
- PHP syntax and JS syntax checked.
- Editorial geometry: 7 isolated Chromium viewports (1920, 1440, 1536, 1024, 768, 390, 320); no horizontal overflow; reflection and reduced-motion verified.
- Slider: 3 viewports (1440, 390, 320) using temporary image fixtures, shortened hold/fade for tests. Wrap, corrupt file skip, natural filename order, encoded spaces/hash, hover pause/resume, manual controls, focus, global motion, offscreen pause/resume, geometry, empty/single and reduced-motion verified.
- Kinetic & Element Reveal regression: 5 viewports each, trigger bands, cleanup, geometry and reduced motion.
- Gallery/stack regression: 8 viewports, centered gallery, depth, reverse wheel/touch, keyboard, light/dark and fallback.
- Design system regression: 7 viewports, both themes and header, mobile menu, motion preferences.

Limitations: browser tests use PHP-rendered HTML and actual CSS/JS in isolated Chromium; live production HTTP origin, active V6.1 playback, real photos in the user's new folder, Safari/Firefox, physical touch and GPU performance not verified. Screenshots use temporary previously supplied project photographs, not included in the patch. The original Material Typography browser integration test is not applicable to the new section; its unit tests remain active.
