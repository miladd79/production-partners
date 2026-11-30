# Phase 07.0 — How We Work / Architectural Blueprint

## Scope and baseline

Based on GitHub `main` at `977573adb43209d5f27e65348255bf9d4da21c7a` (index blob `6739b03498a6e5b95f01faaa471ce826dbeb04da`). The GitHub tree had no Phase 07 or How We Work assets. Phase 06.3 was not present on GitHub; unpublished local Codex work cannot be inspected. Keep this patch on an independent feature branch; do not merge it while Phase 06.3 is unreviewed.

Only `index.php` is changed (three additions: stylesheet, ES module and PHP include after Why Partner/Capabilities). The new component is self-contained. No changes to hero, video, portfolio, scroll, theme, performance profiles or other existing sections. No new library, canvas, WebGL, scroll capture or continuous RAF.

## Design and assets

- Editorial two-line heading, short supporting copy and four ordered articles. Shared design tokens, existing display/body fonts, blueprint grid and red stage nodes. 4 / 2 / 1 columns; touch tablets through 1366px use two columns.
- Four source PNGs total **10,462,428 bytes**. Seven production WebP files total **192,382 bytes** (960×720 transparent canvases, quality 88). This is a comparison of transformed assets, not a lossless compression benchmark. PNG masters remain in the user handoff and are not committed.
- A1: cropped elevation, baked scan line retouched, SVG dimensions (no invented numeric dimensions) and moving red scan. A faint residual tint may remain from source artwork; the logo is preserved.
- A2: silhouette cutout, three sequential SVG probes at assembly points. The source is flat and occluded surfaces cannot be recovered faithfully. **This is the documented fallback, not independent physical movement of assembly layers.**
- A3: panel and three separately masked material swatches; lift one after another and highlight QC. Conflicting source numeric dimensions and surrounding poster labels removed.
- A4: cropped reception rendering; subtle opacity-only light overlay aligned to baked LED lines. The base illumination is retained; not a simulated light-off render.
- Images are illustrative concepts, not claimed completed client projects. All four process descriptions are visible without JS. Commercial workflow copy follows the short proposed handoff version and remains subject to business approval.

## Motion

A1 3s → A2 4s → A3 3s → A4 4s → rest 2s (16s when all four are visible). One active stage, one timeout; artwork-level IntersectionObserver (45% threshold), only visible stages, restart after pause/re-entry. Existing `pp-motion-change`, `data-motion`, `pp-portfolio-change`, native dialog open state, reduced-motion, visibility and page lifecycle are respected. No new decorative control; reuse the site's shared footer preference and skip link. Existing kinetic-text initializer is imported for early/quick header reveals. Static artwork and copy are the default.

## Verification performed

- GitHub `main` branch and recursive tree examined; local reconstructed index blob exactly matches GitHub SHA.
- PHP syntax: index and component passed. JS syntax passed. Node unit tests 2/2 passed using a local stub of the existing kinetic module (pure scheduler functions do not call it).
- Isolated Chromium using PHP CLI-rendered component, real new CSS/JS and embedded actual WebP assets: 8 viewport/touch scenarios × 2 themes passed (320×700, 390×844, 768×1024, 1024×768, 1194×834 touch, 1366×1024 touch, 1440×900 and 1920×1080). Checked all images decode, grid columns, no horizontal overflow, reduced motion and no page errors. Desktop sequence advanced via Playwright virtual clock; global preference, simulated document visibility, portfolio event, native dialog, offscreen/re-entry passed. Mobile visible-stage scheduling and no-JS copy passed.
- The isolated fixture used the matching token subset, fallback fonts and a kinetic initializer stub because the private repository could not be cloned into the container. These are **not** a full landing-page regression, real network/lazy-load benchmark, actual kinetic integration check, hardware GPU measurement or physical device test. The test runner is included for use on the actual checkout; it renders offline by inlining resources, and the screenshot fonts may differ from production.
- HTTP navigation was blocked by the execution environment. Verify HTTP assets and full PHP route on the local project. Run the entire existing Node/PHP/browser suites, theme and kinetic reveal integration, hero transitions, gallery/modal, 80–200% zoom, real touch devices and performance inspection before production or merge.
- Binary Git patch is generated with `git diff --binary` and checked against a clean reconstructed baseline index with new paths absent. It does not represent a full cloned Git tree. No production deployment or main merge is requested by this change.

## Local QA commands

```powershell
node --test tests/*.test.mjs
php -l index.php
php -l components/how-we-work.php
python tests/how-we-work-isolated.py
php -S localhost:8000
```

The isolated Python test requires Playwright with Chromium and PHP CLI. Run the existing project-specific full browser and PHP tests as well. A2 true exploded motion remains a future artwork task requiring independent transparent layers / reconstructed occluded surfaces. Do not mark the full production QA or Phase 06.3 complete based on this report.


## Phase 07.0.2 — Recorded-motion review and refinement

A user-provided browser recording was reviewed frame-by-frame (1920×624, 30 fps, 16.87 seconds). The original 3s / 4s / 3s / 4s stage timing and 2s rest slot are retained; the scheduler and lifecycle integration are unchanged.

### Findings addressed

- **A1 / Align:** retained the architectural measurement scan; added a controlled glow so the scan reads as a technical inspection rather than a thin red line.
- **A2 / Engineer:** enlarged the four component labels for the four-column desktop layout, aligned each leader with its assembly point, animated leader/ring drawing in sequence, and increased the completed-callout opacity so earlier annotations no longer disappear into faint ghost text.
- **A3 / Produce:** changed the material labels from rounded tooltip-like pills to compact blueprint tags with stems and anchor dots. The swatches lift with a clearer depth shadow; the QC frame and check mark draw in sequence after the samples.
- **A4 / Deliver:** replaced the opacity-only logo frame with a distinct installation sequence: warm LED tracing along the existing ceiling-light geometry, a blueprint outline and four corner registrations around the existing sign, a red level sweep, a target lock, and an **INSTALLED** verification stamp. The artwork and logo themselves remain unchanged.
- **Accessibility:** reduced-motion and the shared motion-off preference retain a static version of the A2/A4 annotations instead of hiding the technical overlays.

### Scope and verification

Only the How We Work component, its isolated stylesheet, its focused tests, and this report are changed. No layout, content copy, source imagery, global design tokens, scheduler timing, other landing-page sections, or dependencies are changed. No continuous animation loop, canvas, WebGL, scroll interception, or new library is introduced.

Ten focused Node tests now cover the sequence, visible-stage scheduling, A2 callout readability, A3 material/QC sequencing, A4 installation sequence, and static accessibility fallback. The tests and isolated Playwright runner still need to be executed from the actual project checkout; this GitHub-only editing session cannot truthfully claim a local browser render or full landing-page regression. Do not treat this patch as a deployment or main-branch merge.


## Phase 07.0.3 — Review of the 23.23-second follow-up recording

The follow-up recording was inspected at 1920×608, 30 fps (23.23 seconds). Three visual defects were confirmed and corrected:

- **Rail pulse clipping:** the active node's expanding ring was clipped by `.hww-rail { overflow:hidden }` and had insufficient clearance at the bottom of `.hww-art`. The rail now allows its pulse/shadow to render outside its own box, and the artwork receives a 9px bottom safety area. The parent artwork remains clipped to preserve its rounded outer edge.
- **A2 callout legibility:** enlarged the SVG callout type from 14 to 18 viewBox units and increased each label plate to 40 units high. Repositioned the four plates and their leader endpoints to preserve clear spacing and alignment at the 4-column desktop size.
- **A3 tag width:** removed the forced 90px minimum width. Material tags now use content-sized width with tighter horizontal padding and letter spacing; the mobile variant is tighter still. Leader stems and anchor dots remain centered on each tag.

The scheduler, 3s/4s/3s/4s stage durations, two-second rest, A1–A4 artwork, A4 installation animation, page layout, global tokens and other landing-page sections remain unchanged.

An additional focused Node test covers pulse overflow and artwork clearance. The focused Node/Playwright suites still need to be run in the actual local checkout; this GitHub editing pass does not claim a local browser render or production deployment.


## Phase 07.0.4 — Unclipped rail pulse

The follow-up screenshot showed persistent clipping. The previous 8px node and 12px outer shadow scaled together by 1.56, reaching almost 50px in diameter; opening rail overflow alone did not remove the parent artwork clipping. The halo is now a separate 36px maximum-diameter pseudo-element with an inset shadow, animated at scale 0.67–1. The central node remains 8px and is not scaled. The rail is 40px high, leaving 2px clearance on both sides even at peak size; artwork bottom padding changes from 9px to 0, so the total panel height increases by only 3px. The rounded parent clipping, stage durations and A1–A4 artwork/animations are retained.

Validation: an isolated Chromium fixture with the revised rail rules, representative light/dark tokens and four nodes passed 336 geometry samples (6 viewport widths × 2 themes × 7 animation times × 4 nodes), with pixel checks confirming the top and bottom of the peak halo were visible. The fixture is not a full project render. The repository's focused Node assertion and Playwright runner now include regression coverage for the actual animation bounds; the full checkout suite still needs execution. No main merge or deploy.
