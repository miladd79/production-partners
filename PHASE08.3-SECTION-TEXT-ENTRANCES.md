# Phase 08.3 — Shared section text entrances

## Goal
Bring White-label Partnership, How We Work, and Testimonials into the same entrance-motion language already used by Beyond Design and Why Partner. Reuse the existing `kinetic-text.js` engine and `kinetic-text.css`; do not introduce a second generic reveal engine.

## Motion treatment
- Section kickers / eyebrows: quick subtle reveal, early activation band.
- Main section headings: line-stack reveal with the existing architectural easing.
- Supporting paragraphs: quick subtle reveal with small staggered delays.
- Partnership diagram labels, benefit headings/descriptions, footer copy and CTA label: subtle staggered reveals, independent from the repeating diagram animation.
- How We Work A1–A4 stage identifiers, stage names and descriptions: subtle reveals as each stage enters view. Existing A1–A4 artwork and rail timelines are unchanged.
- Testimonials intro and rating summary: shared kinetic text reveal. Review-card topic, quote and reviewer identity use a separate short stagger when the review board first enters view and on pagination, so hidden pages do not animate offscreen.

## Accessibility and lifecycle
- The shared kinetic engine retains original text in the accessibility tree and animates visual copies only.
- Existing `prefers-reduced-motion` and site `data-motion=off` preferences are respected.
- Testimonial card text motion is suppressed for reduced motion / motion-off.
- No changes to copy, card layout, pagination, rating counter, star wave, or partnership diagram animation.
- Text motion is triggered on viewport entry; no autoplay or scroll interception is introduced.

## Files
- `components/partnership.php`
- `assets/js/partnership.js`
- `components/how-we-work.php`
- `components/testimonials.php`
- `assets/js/testimonials.js`
- `assets/css/testimonials.css`
- `tests/section-entrances.test.mjs`
