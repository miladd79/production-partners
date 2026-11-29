# Phase 02 — Beyond the Design / Architecture of Collaboration

## Scope
Built against `production-partners.zip` with the supplied Phase 01.9.6 patch applied. The three insertions in `index.php` are also compatible with the original ZIP. The new section is inserted immediately after the existing hero/selected-work component and before the existing temporary CTA. No hero, video source, scroll controller, header or font files were changed. Uses existing Space Grotesk/Manrope and paper/gutter tokens. The approved D3 visual direction and D partnership strategy are retained. The supplied `Mayhew-Logo_Inverted.svg` is copied byte-for-byte.

## Rendering
Actual HTML text (not baked into an image), SVG for two laminated-glass-like panes, simulated reflected architectural mullions, polished edges and a single animated reflection group. Orange dimensional BUILD uses static text shadows. This is a stylized material study, not a physically accurate optical simulation; no WebGL, backdrop blur, video or additional library is introduced. A 13-second alternate reflection is paused outside the glass viewport, or on hidden tabs. Reduced-motion and no-JS paths remain readable and static. All new CSS is namespaced; no wheel or scroll handlers. Mayhew link opens the official external site in a new tab. The existing project enquiry destination is reused (confirm before launch). The white-label collaboration description is based on the client-provided information; approve public use of the logo and copy before launch.

## Tests performed
- `php -l index.php` and `php -l components/beyond-design.php`; Node syntax check.
- Existing Node suite: 28/28 (Phase 01.9.6 baseline).
- `tests/beyond-design-isolated.py`: actual PHP-generated markup, local CSS/fonts and new JS in Chromium; 1440x900, 1536x705, 768x1024, 390x844, 320x640. Checks horizontal overflow, word separation, glass text containment, visible reflection transforms, offscreen pause, logo decode, no-JS and reduced-motion.
- Section-only screenshots omit the existing fixed header intentionally. No claim of physically accurate reflection or measured FPS improvement.
- Actual HTTP navigation is blocked by the test environment (ERR_BLOCKED_BY_ADMINISTRATOR); the isolated browser tests do not execute the existing hero controller. Existing unit tests were run but integrated scrolling, slow-network tests, browser-specific rendering and physical-device performance remain for local QA.

## Local QA
Run `node --test tests/*.test.mjs`, `python tests/beyond-design-isolated.py`, and the existing hero regressions. Run `php -S localhost:8000` and scroll through the actual hero into the new section. Verify continuous natural scrolling, header contrast, absence of layout shift, reflection visibility/pausing, link destinations, mobile sizing, Firefox/Safari and reduced-motion. Use Performance recording to inspect reflection GPU/paint cost on a real machine. The next capabilities section is not implemented in this patch.

## Phase 02.1 — Compact collaboration layout
- The heading reads DESIGN. BUILD. / TOGETHER. in DOM and visual order, with equal baseline font sizes on the first row and the original glass below. The annotation labels remain under their corresponding words on wide displays.
- Removed the reflection play/pause control, its JS listeners and CSS. The original reflection animation is unchanged and still suspends offscreen or in a hidden tab. Reduced motion and no-JS remain static. Removing the explicit control means there is no independent pause mechanism for continuous decorative motion; assess WCAG 2.2.2 before public release (a finite animation or unobtrusive accessible control may be needed).
- Reduced section spacing and partner padding; moved the official external Mayhew link immediately beneath the supplied logo. Removed Workplace design label and final decorative arrow, keeping the brand tagline.
- Isolated Chromium 1440x900: section 1820.55 -> 1310.55 CSS px; Mayhew 426.69 -> 311.47 CSS px. 390x844: section 1406.91 -> 1092.67; Mayhew 530.45 -> 429.56. Baselines from Phase 02 isolated test. No hero or logo file changes.
- Five isolated viewport checks passed, including same-row heading, horizontal separation, glass below both words, text within glass, link placement, removed UI, animated reflection, offscreen suspension and reduced-motion fallback. Integrated HTTP, physical mobile and Safari not verified.
