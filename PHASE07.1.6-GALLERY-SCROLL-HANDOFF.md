# Phase 07.1.6 — Gallery scroll handoff

Base: 1846a373da7f95392fe2ee874bdf2e319087d1ab (header height).

## Cause
The wheel driver preserves ownership after automatic transitions until a 260 ms quiet gap. Every intercepted event updates lastWheel, so a continuous wheel/trackpad stream can remain captured indefinitely even after the gallery or its stacking exit has settled. Mouse pointerdown cancels ownership, explaining the reported click-to-resume symptom. This is a reproduced driver-level defect, not proof that all physical-device symptoms have the same cause.

## Fix
Keep existing stage stops, durations, easing, rendering and return guards. At completion of forward stage 3 or 4, cap residual wheel ownership at twice quietMs (520 ms by default), measured from completion rather than renewed by each wheel event. A normal fresh gesture still releases immediately after the original quiet interval. After the native viewport has already crossed the stack boundary, downstream wheel is released immediately. No timer, additional RAF, automatic scroll without input, or pointer/focus workaround. Earlier split and reverse gesture gates remain intact. Touch and keyboard handlers are unchanged.

## Validation
The original ten route/geometry assertions and six new deterministic wheel/RAF regressions were executed against the actual fetched module in an isolated JavaScript harness with mocked DOM/clock. The continuous wheel regression fails on the original code and passes with the fix. This is not a full Node or browser run. Run `node --test tests/hero-stage-scroll.test.mjs tests/hero-gallery-handoff.test.mjs` and `python tests/phase06.1.2-bidirectional-scroll.py` from the checkout; verify the live PHP page with actual mouse and trackpad. No visual or media changes. No merge/deploy.
