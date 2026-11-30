# Phase 08.4 — Testimonials drag navigation and shared editorial typography

## Testimonials interaction
- Enlarge the two circular review-navigation controls to 48px with 21px arrows while preserving their existing placement and visual treatment.
- Add pointer-based horizontal drag for mouse, pen and touch. A deliberate horizontal gesture changes one page; vertical touch movement remains native scrolling through `touch-action: pan-y pinch-zoom`.
- Keep the existing previous/next buttons, keyboard navigation, live range announcement, responsive 4/2/1 card pagination and reduced-motion behavior. No autoplay, looping, wheel handling or scroll lock.
- Expose the review board as a carousel to assistive technology.
- Stretch the rating summary and review region to the same top and bottom edges in the two-column desktop layout; compact layouts remain naturally stacked.
- Remove the visible editorial source note: “Selected excerpts from Google reviews. Topics are editorial.” The lead and Google source link remain.

## Shared typography audit (Hero excluded)
A shared non-hero scale is now defined in `assets/css/design-tokens.css` and applied to section headings, leads, body copy and eyebrows:
- Section H2: `clamp(32px, 3.8vw, 54px)`
- Compact section H2: `clamp(24px, min(3.6vw, 5.2svh), 42px)`
- Lead: `clamp(15px, 1.15vw, 17px)`
- Body: `clamp(14px, 1.05vw, 16px)`
- Eyebrow: 11px, weight 650, tracking .12em
- Card title: `clamp(16px, 1.45vw, 20px)`
- Partner display heading: `clamp(22px, 2.4vw, 34px)`

The audit covers Beyond the Design, What We Deliver, Why Partner With Us, White-label Partnership, How We Work and Testimonials. Hero H1 typography remains independent and unchanged. Dialog headings, rating numerals, review quotes, micro-labels and navigation controls retain their role-specific optical sizes rather than being forced into the section-heading scale.

Beyond the Design's two missing section-label dots are added so all section eyebrows follow the project's red-dot signature. Existing palette, content rail, radius tokens, section spacing, card composition and motion architecture are retained.

## Verification
- Added Node regression coverage for shared type tokens, section heading adoption, Hero exclusion, eyebrow markers, testimonial drag direction, control size and source-note removal.
- Existing review quote sizing remains 16–17.5px desktop and 17px mobile, preserving the earlier readability adjustment.
- Browser drag behavior, responsive visual alignment and Safari/physical-device touch still require local browser QA; no deployment is performed by this change.
