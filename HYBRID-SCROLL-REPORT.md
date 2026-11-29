# Phase 01.9.3 Hybrid — automatic reveal/split, manual rotation, automatic portfolio

This patch replaces (not extends) the earlier Phase 01.9.3 stage-scroll proposal. Base: the latest `production-partners(1).rar` source with Phase 01.9.2 live-card hotfix. Do not apply the earlier Phase 01.9.3 patch. No video assets, shader, tile engine, live-panel renderer, PHP markup, CSS or typography changes.

## Approved interaction

- Initial hero → automatic reveal, text exit, full-colour handoff and four-card split: one intentional scroll, 1650 ms. No independent full-colour stop. Existing intro/panel crossfade completes before visible separation starts at .17.
- Four separated live video cards (progress .40) → manual scroll scrubbing to final staggered rotation (.736). Actual document scroll remains the only geometry clock. The existing rotateY, rotateZ, stagger (.012), perspective, scale and card geometry remain authoritative. Input stops = rotation stops; no time-based completion. Manual input budget is 900 normalized CSS wheel pixels or 650 touch pixels over the full band, with a maximum of 15% of the rotation band per input event. Fractional movement is retained across events. No input is queued.
- All four project faces fully revealed (.736) → fresh intentional scroll triggers the portfolio morph, 1200 ms. Heading and paper background transition now begin with morph, not during rotation. Fifth-card reveal and final geometry remain the original implementation.
- At 1.0, a fresh scroll resumes native document scrolling. Reverse direction: automatic gallery collapse, manual reverse rotation, automatic return from the split to the hero. A wheel gesture crossing the track from outside first stops at its nearest boundary. Touch capture is limited to swipes beginning on the sticky hero; touch scrolling outside it remains native.

Wheel/trackpad momentum is discarded during automatic transitions and at manual endpoints. New wheel gesture = 260 ms quiet interval; one deliberate new swipe after lifting the finger. Native keyboard, scrollbar, direct links, browser zoom, nested scroll regions, horizontal/multitouch gestures, open dialogs, mobile menu and reduced-motion bypass the enhanced scroll where appropriate. Explicit navigation may intentionally skip stages. There is no additional progress bar or visible UI. Existing video lifecycle is untouched; the manual stage never calls pause, seek or play. Actual video behaviour remains governed by the existing live-panel controller (including user pause and front-face visibility).

## Configuration

`assets/js/hero-stage-scroll.js` exports `STAGE_SCROLL`: `enabled`, `touch`, `quietMs`, `wheelThreshold`, `revealSplitMs`, `galleryMs`, `manualWheelPx`, `manualTouchPx`, `maxManualStep`. Set `enabled: false` to return to native continuous input; the small stage-boundary timing refinements remain. Development diagnostics are exposed at `window.__PP_HERO__.getDiagnostics().stageScroll` with phase, manual progress, running, target, and wheel ownership. Stop positions are rounded to CSS pixels with tolerance for fractional scroll offsets; exact visual stop progress can vary by roughly a CSS pixel.

## Verification performed

- `node --test tests/*.test.mjs`: 21/21 passed on the patched base.
- JavaScript syntax checks, Python integration test syntax and PHP index lint passed.
- Isolated Chromium test using the actual new input module and motion config, a mock sticky track, accelerated automatic durations: heavy wheel burst stops directly at split; stationary manual scrub; manual reversal; bounded huge delta; momentum blocked at both boundaries; fresh gesture enters gallery; native exit/re-entry; automatic reverse; keyboard escape; reduced motion. Passed.
- Isolated Chromium mobile emulation with actual CDP touch input: first swipe reaches split; manual drag, stationary hold, reverse drag, long swipe stops at last rotation, fresh swipe reaches gallery, pinch not captured. Passed. This is not a physical mobile/trackpad test.
- Actual PHP app served and returned HTTP 200. Integrated Chromium navigation failed with `ERR_BLOCKED_BY_ADMINISTRATOR` before page load. Full WebGL/video UI, actual Chrome/Firefox/Safari, physical trackpad and mobile tests remain unverified. The isolated fixture does not prove visible video continuity or actual card composition.

## Local verification

From project root with PHP server running, run `node --test tests/*.test.mjs`, `python tests/stage-scroll.py`, `python tests/video-hero.py`. Install Playwright and Pillow if not already present. `BASE_URL` may be set to the actual local server URL (default http://127.0.0.1:8765). `CHROMIUM_EXECUTABLE` may point at an installed Chromium binary; otherwise the tests use Chrome. `python tests/stage-scroll-isolated.py` runs the independent browser fixture without a server. Manually test repeated wheel/trackpad bursts, phone swipes, early scrolling, zoom, reverse, stationary live video, manual video pause, direct Our Work navigation and exit to next section. Existing video regression test validates visible pixels, not only currentTime. Do not report integrated success until these tests actually pass locally.
