# Phase 06.0.1 — Regression closure and frame pacing

## Responsive fixes

The saved pre-optimization Phase 05.7 baseline and the Phase 06.0 checkout have byte-identical `assets/css/portfolio.css`. Both lack the Phase 05.5 horizontal tag rules. The discrepancy therefore predates Phase 06.0 in the available snapshots. The original removal could not be dated from the local Git import.

- `assets/css/portfolio.css` restores overflow scrolling, non-shrinking and non-wrapping tags, and hidden scrollbars within the existing Bottom Sheet query. Desktop tags retain their wrapping behavior.
- `assets/css/main.css`, `assets/js/header.js`, `assets/css/why-partner.css` and `assets/js/why-partner.js` apply the same compact behavior at up to 1024 CSS px or up to 1366 CSS px with a coarse primary pointer. That includes the no-JS menu, the CTA inside the menu, the landscape height limit, keyboard tab orientation, and rail-local scrolling to focus or selection. The menu closes on breakpoint changes.
- `tests/phase06-tablet.py` exercises 1194 × 834 and 1366 × 1024 with touch and with mouse input, including a native touch swipe on an overflowing tag rail, breakpoint changes while the menu is open, keyboard tab selection, CTA placement and overflow bounds. Test-only extra tags allow the rail to overflow at large widths. All four cases passed using the PHP-rendered page and local media.

## Frame pacing

Measured three alternating pairs in installed Chrome on Windows at 1440 × 900. Both sides used the same local range-capable server, shipped video, input timings and capture windows. Each first run also collected a Chrome DevTools trace. RAF intervals describe callback cadence. Trace durations are event sums and can overlap across threads.

| Transition | RAF P95 median, ms | Worst callback interval, ms | Style recalculation median, ms | Layout median, ms | Renderer task median, ms |
| --- | ---: | ---: | ---: | ---: | ---: |
| Split | 33.3 → 17.1 | 216.2 → 33.4 | 113.2 → 86.7 | 27.7 → 24.7 | 552.9 → 465.0 |
| Rotation | 16.9 → 16.8 | 99.9 → 50.0 | 4.9 → 6.5 | 3.8 → 4.8 | 80.6 → 95.0 |
| Gallery morph | 33.4 → 33.4 | 116.7 → 100.1 | 91.8 → 86.4 | 27.4 → 24.7 | 382.0 → 386.4 |
| Layered transition | 33.4 → 33.5 | 233.3 → 133.2 | 284.5 → 48.6 | 5.0 → 4.4 | 500.6 → 292.4 |

The independent baseline also showed substantial run-to-run variation, including 17–83 ms gallery P95 and 34–100 ms layered P95. Differences in split and rotation cannot be attributed to the layered fix. The reproducible work reduction was layered style invalidation. In the first paired trace, layered `UpdateLayoutTree` went from 120.0 to 49.7 ms and layered `RasterTask` went from 82.0 to 178.1 ms. The raster increase and near-identical P95 temper the style improvement.

`assets/js/hero-controller.js` now writes depth and clarity directly to `.work` and `.bd-shell`. `assets/css/layout-system.css` registers those CSS numbers as non-inherited, preventing a change on each scroll frame from propagating through the surrounding trees. Filter radii, opacity, geometry, progress mapping and durations use the original values. The baseline traces showed substantial paint and layout activity during the split and morph. Width/height changes, overlapping card radii, shadows, clipping, Canvas and backdrop effects are interdependent. The trace did not establish an equivalent geometry rewrite or isolate a single dominant cause for those transitions, so their rendering code was preserved.

## Visual comparison

Matched 1440 × 900 poster-based captures at fullscreen, split, rotation, gallery and two layered depths. Fullscreen, split and rotation were pixel-identical. Mean channel differences across each of the remaining images were about 0.0003, 0.0003 and 0.115 on a 0–255 scale, respectively. The paired captures and per-channel results are included with the QA evidence. The stage and Canvas interaction tests use live video separately.

## Verification gate

The active gate passed. Native video, stage geometry, forward/reverse wheel and touch transitions, modal focus and scroll lock, compact navigation and both responsive tag modes passed targeted verification. Two real-media full-page runs covered 1440 × 900 mouse/keyboard and 390 × 844 emulated touch. Each ran the stage sequence, hide/resume playback, keyboard navigation, resize and 20 dialog cycles. The 1194 × 834 and 1366 × 1024 cross-input results are recorded above.

| Historical result | Phase 06.0.1 disposition |
| --- | --- |
| `phase05.3-responsive-tabs-header.py`, `gallery-return-isolated.py`, `hero-rows-auto-theme-isolated.py`, `design-system-isolated.py`, `beyond-design-isolated.py`, `short-viewport-isolated.py` | Passed. The result supersedes the timeouts and unverified cases for these suites in the previous report. |
| `native-video-isolated.py` | Passed with a stream-copy test excerpt, while the full-page gate decoded the untouched shipped files. |
| `stage-scroll.py` | Passed the final real-media rerun. The archived reverse sequence was sending its first reversal before the automatic layer exit could finish. The fixture now awaits the completed layer and verifies actual gallery position alongside the existing progress assertion. It also waits for fonts before input. Earlier startup and long-burst timeouts remain visible in the logs. |
| `browser-smoke.py`, `chrome-compat.py` and old Flip Tiles expectations | The older smoke test explicitly asserts a mounted tile renderer, which this native-video revision does not contain. Full-page and native-video suites cover the active implementation. |
| `horizontal-hero-isolated.py` | The script generates a re-encoded 360 px clip. This phase used the shipped media in the active tests and the existing tablet/row fallback fixture. |
| `entrance-flash.py`, `glass-header.py`, `responsive-motion.py`, `scroll-reset.py`, `scroll-split-card.py`, `typography-icons.py`, `video-hero.py` | Historical HTTP and screenshot drivers remain unverified as complete suites. Some wait for network idle while the hero loads. Current equivalents cover the active code. |

The new Phase 06.1 inspector does not alter the render path. There was no video re-encode, Canvas resolution change, adaptive switch or upload. Physical device and production delivery measurements remain open.

The pre-existing video optimization report and portfolio photos added locally during the session were preserved. The paired Phase 06.0.1 captures use their original matched snapshot rather than comparing across a gallery media change.

[QA evidence, traces and screenshots](<C:/Users/root/AppData/Local/Temp/pp-phase061-af79e750/PHASE06.1-QA-EVIDENCE.zip>)
