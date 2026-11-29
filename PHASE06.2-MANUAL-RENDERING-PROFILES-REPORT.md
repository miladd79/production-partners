# Phase 06.2 — Manual Rendering Profiles

The comparison starts at `10a8e6f` (Phase 06.1.2). The original production rendering is the Ultra reference. The Phase 06.2 brief also describes manual desktop rotation from Phase 06.1. The later checked-out Phase 06.1.2 uses a single automatic rotation-and-gallery step by default on desktop and touch. Its gesture configuration, timings, thresholds and reverse sequence are preserved.

## Usage and isolation

Start PHP’s local development server with an explicit opt-in in PowerShell.

```powershell
$env:PP_PERF_DEV = '1'
php -S 127.0.0.1:8080
```

Open `http://127.0.0.1:8080/?debug=1&perf=1`. Use the quality buttons or **Restore Original Quality**. The inspector shows the requested, active and pending values. **Export JSON** includes the same state and the timing history. There is no stored preference. Each page load starts at Ultra.

Authorization requires the PHP development SAPI, the opt-in and matching local host and peer addresses. The existing optional LAN IP pair requires the same explicit opt-in. Forwarded headers deny access. An ordinary deployment, including PHP-FPM behind a loopback proxy, cannot authorize these controls. Keep the opted-in development server on a trusted network. A forwarding proxy that strips forwarding headers can be indistinguishable from a direct connection to the development server itself.

## Profile settings

| Setting | Ultra and original | Balanced | Performance |
|---|---:|---:|---:|
| Live Canvas resolution scale | 1.00 | 0.85 | 0.70 |
| Gallery blur maximum, desktop | 8 px | 5 px | 2 px |
| Gallery blur maximum, up to 800 px | 4 px | 2 px | 1 px |
| Next-section entry blur maximum, desktop | 8 px | 5 px | 2 px |
| Next-section entry blur maximum, up to 800 px | 3 px | 2 px | 1 px |

Canvas scaling follows the original 1920 px longest-edge cap and does not use device pixel ratio. The original rounded backing size defines the source crop for all profiles. A separate, scaled destination remains divisible by four along the sliced axis. The same frame feeds all four columns or rows. Layout and focal geometry stay in CSS pixels.

The gallery and entry maxima are separate. Each override applies directly to its consuming element. The scroll path still updates only the registered, non-inherited progress properties. Opacity, lift, scale, timing and resulting geometry use the original expressions. KPI entrance, idle SVG movement and the glass reflection keep the same behavior across profiles.

## Safe switching

A request can commit after the scroll and resize events are quiet, at fullscreen or at a settled gallery or later position. It waits through a running or queued stage transition, any front-facing live Canvas, a layered pose, a portfolio dialog, hidden-tab state or an active finite animation. Quiet split cards still block a Canvas resize. Requests supersede one another and selecting the current profile clears an obsolete request.

The update preserves the current scroll and media time. It invalidates the cached slice dimensions and timestamp only while Canvas is out of view. The next visible draw allocates each needed backing store, uses a fresh frame and reveals only a successfully painted surface. Untouched hidden stores can still appear at their previous dimensions in export until their next draw. Inspector controls do not cancel the stage driver’s current gesture.

## Performance report format

Version 2 stores bounded per-profile stage intervals, windows, long tasks and calibration. The top-level `summaries`, `history` and `longTasks` are views of the active profile. Starting another profile closes the current window and clears the interval spanning the boundary. The inspector body updates at most twice per second and uses the existing monitor RAF loop.

The earlier lower-20th-percentile estimator could treat a sustained 33.3 ms interval as its own reference and report zero late frames. The same estimator now uses an independent low-load gallery sample, taken after movement and finite animation settle and while video and Canvas are idle. Under eight intervals are insufficient. Observed intervals of 25 ms or slower are ambiguous, and a widely dispersed sample is variable. Only stable observations produce a late-frame reference. The ratio counts callbacks exceeding 1.5 times that reference. RAF measures callback cadence and does not identify physical display refresh. Historical summaries use the current low-load calibration for their profile.

## Modified files

| Files | Change |
|---|---|
| `assets/js/performance-config.js`, `assets/js/adaptive-performance.js` | Profile values, safe-point decisions and latest-request handling |
| `assets/js/hero-live-panels.js`, `assets/js/hero-media-geometry.js` | Separate cover geometry and backing dimensions |
| `assets/js/hero-stage-scroll.js` | Isolate development inspector input from gesture handling |
| `assets/js/performance-inspector.js`, `assets/js/performance-monitor.js` | Controls, diagnostics, safe scheduling, calibration and export |
| `assets/css/layout-system.css`, `assets/css/debug.css`, `index.php` | Scoped blur values, inspector controls and explicit development gate |
| `tests/rendering-profiles.test.mjs` | Profile, Canvas, safe-point, queue and calibration regressions |

## Canvas and visual comparisons

| Viewport and profile | Master backing | Each of four panel backings | Total master + panel pixels | Reduction from Ultra |
|---|---:|---:|---:|---:|
| 1440 × 900, Ultra | 1440 × 900 | 360 × 900 | 2,592,000 | — |
| 1440 × 900, Balanced | 1224 × 765 | 306 × 765 | 1,872,720 | 27.8% |
| 1440 × 900, Performance | 1008 × 630 | 252 × 630 | 1,270,080 | 51.0% |
| 390 × 844, Ultra | 390 × 844 | 390 × 211 | 658,320 | — |
| 390 × 844, Balanced | 332 × 716 | 332 × 179 | 475,424 | 27.8% |
| 390 × 844, Performance | 273 × 592 | 273 × 148 | 323,232 | 50.9% |

The first paint uses five allocations, one for each backing store. The test accounts for subsequent allocations separately from draws. These pixel counts characterize the backing stores. Browser surfaces, GPU allocation and shader cost require separate measurement.

The screenshot set uses the original assets at media time 2.25 s. On both viewports, Ultra four-card, gallery and layered-transition captures matched `10a8e6f` pixel for pixel. The full-screen captures differed by a mean absolute RGB value below 0.001 on the 0–255 scale. Typography, card positions, framing and final gallery geometry were inspected at equivalent positions. Balanced softens some Canvas detail, and Performance makes the loss of fine texture easiest to see on the mobile rows. The layered transition shows the intentional difference in softness.

At 13% overlap the desktop gallery and entry filters resolved to 1.04 / 7.04 px in Ultra, 0.65 / 4.40 px in Balanced and 0.26 / 1.76 px in Performance. The mobile filters resolved to 0.52 / 2.64 px, 0.26 / 1.76 px and 0.13 / 0.88 px, respectively.

| Comparison | Original | Ultra | Balanced | Performance |
|---|---|---|---|---|
| Desktop split cards | [PNG](tests/artifacts/phase06.2/screenshots/visual-desktop-baseline-cards.png) | [PNG](tests/artifacts/phase06.2/screenshots/visual-desktop-ultra-cards.png) | [PNG](tests/artifacts/phase06.2/screenshots/visual-desktop-balanced-cards.png) | [PNG](tests/artifacts/phase06.2/screenshots/visual-desktop-performance-cards.png) |
| Desktop layered transition | [PNG](tests/artifacts/phase06.2/screenshots/visual-desktop-baseline-layer.png) | [PNG](tests/artifacts/phase06.2/screenshots/visual-desktop-ultra-layer.png) | [PNG](tests/artifacts/phase06.2/screenshots/visual-desktop-balanced-layer.png) | [PNG](tests/artifacts/phase06.2/screenshots/visual-desktop-performance-layer.png) |
| Mobile split rows | [PNG](tests/artifacts/phase06.2/screenshots/visual-mobile-baseline-cards.png) | [PNG](tests/artifacts/phase06.2/screenshots/visual-mobile-ultra-cards.png) | [PNG](tests/artifacts/phase06.2/screenshots/visual-mobile-balanced-cards.png) | [PNG](tests/artifacts/phase06.2/screenshots/visual-mobile-performance-cards.png) |
| Mobile layered transition | [PNG](tests/artifacts/phase06.2/screenshots/visual-mobile-baseline-layer.png) | [PNG](tests/artifacts/phase06.2/screenshots/visual-mobile-ultra-layer.png) | [PNG](tests/artifacts/phase06.2/screenshots/visual-mobile-balanced-layer.png) | [PNG](tests/artifacts/phase06.2/screenshots/visual-mobile-performance-layer.png) |

## Performance measurements

Headless Chrome 158.0.8127.37 on Windows used the real desktop MP4 and the same 1440 × 900 viewport, input sequence and stage boundaries. There were three trials per profile at each CPU setting. The order rotated across trials. The table pools stage callback intervals within each condition. Each cell shows median / P95 / worst in milliseconds, then the late ratio. Late uses the independent same-trial gallery reference. CPU 4× throttles Chrome’s renderer and leaves mobile GPU behavior unmeasured. Concurrent legacy test work and local browser scheduling contribute to variation.

### CPU 1×

| Stage | Ultra | Balanced | Performance |
|---|---:|---:|---:|
| Fullscreen | 16.7 / 16.8 / 17.1 / 0.0% | 16.7 / 16.9 / 166.8 / 0.7% | 16.7 / 16.8 / 17.5 / 0.0% |
| Hero split | 16.7 / 33.4 / 250.0 / 16.5% | 16.7 / 33.7 / 416.6 / 23.4% | 16.7 / 33.6 / 166.5 / 22.9% |
| Four live cards | 16.7 / 16.9 / 150.1 / 1.3% | 16.7 / 16.9 / 17.3 / 0.0% | 16.7 / 16.8 / 83.4 / 0.6% |
| Rotation | 16.8 / 50.0 / 183.3 / 37.0% | 16.9 / 33.6 / 266.5 / 37.5% | 16.8 / 33.5 / 249.8 / 33.3% |
| Gallery morph | 33.4 / 108.5 / 233.2 / 80.4% | 33.5 / 68.2 / 183.6 / 84.7% | 33.3 / 50.3 / 216.6 / 76.2% |
| Layered forward | 16.8 / 125.0 / 200.2 / 37.5% | 16.9 / 66.8 / 133.5 / 40.7% | 16.8 / 70.9 / 266.6 / 37.9% |
| Layered reverse | 16.8 / 33.6 / 183.8 / 29.3% | 16.8 / 33.8 / 66.7 / 36.4% | 16.7 / 49.9 / 66.8 / 27.7% |
| Gallery to split | 33.1 / 50.0 / 266.6 / 53.4% | 33.2 / 49.2 / 150.1 / 59.8% | 32.9 / 49.7 / 99.7 / 51.2% |
| Split to fullscreen | 16.7 / 33.4 / 83.3 / 21.5% | 16.7 / 33.6 / 400.1 / 22.4% | 16.7 / 33.3 / 66.4 / 16.9% |
| Normal page scroll | 16.7 / 50.1 / 199.9 / 22.6% | 16.7 / 49.9 / 166.7 / 28.4% | 16.7 / 33.6 / 183.3 / 25.9% |
| KPI entrance | 16.7 / 16.9 / 33.3 / 1.2% | 16.7 / 16.9 / 17.2 / 0.0% | 16.7 / 16.9 / 33.6 / 2.4% |
| Idle SVG icons | 16.7 / 16.8 / 18.1 / 0.0% | 16.7 / 16.9 / 18.1 / 0.0% | 16.7 / 16.8 / 250.2 / 0.6% |
| Glass reflection | 16.7 / 16.8 / 17.0 / 0.0% | 16.7 / 16.9 / 18.0 / 0.0% | 16.7 / 16.9 / 34.5 / 0.6% |

### CPU 4×

| Stage | Ultra | Balanced | Performance |
|---|---:|---:|---:|
| Fullscreen | 16.7 / 16.9 / 19.5 / 0.0% | 16.7 / 16.8 / 16.9 / 0.0% | 16.7 / 19.0 / 166.5 / 4.8% |
| Hero split | 41.8 / 133.4 / 266.6 / 81.6% | 33.4 / 92.5 / 166.6 / 66.9% | 33.3 / 133.3 / 316.8 / 55.6% |
| Four live cards | 16.7 / 16.8 / 17.0 / 0.0% | 16.7 / 17.0 / 166.7 / 2.7% | 16.7 / 17.0 / 66.7 / 3.2% |
| Rotation | 33.5 / 99.9 / 149.9 / 67.6% | 33.1 / 121.8 / 233.4 / 53.3% | 33.5 / 149.3 / 233.1 / 64.1% |
| Gallery morph | 66.7 / 172.5 / 200.0 / 88.2% | 50.0 / 190.8 / 233.3 / 93.8% | 66.7 / 140.1 / 166.7 / 90.9% |
| Layered forward | 33.2 / 119.2 / 366.4 / 53.8% | 25.1 / 133.6 / 333.1 / 50.0% | 33.3 / 116.4 / 216.3 / 59.7% |
| Layered reverse | 33.3 / 83.1 / 166.8 / 63.9% | 33.3 / 166.6 / 233.4 / 61.8% | 16.9 / 83.4 / 149.4 / 44.5% |
| Gallery to split | 49.9 / 83.4 / 250.1 / 80.8% | 33.4 / 152.3 / 316.5 / 70.9% | 49.7 / 147.9 / 266.2 / 72.8% |
| Split to fullscreen | 33.3 / 83.2 / 149.9 / 69.9% | 33.3 / 116.8 / 383.0 / 58.7% | 33.3 / 99.9 / 250.4 / 53.8% |
| Normal page scroll | 33.2 / 109.2 / 266.5 / 52.0% | 16.8 / 116.5 / 566.6 / 42.5% | 33.3 / 161.6 / 283.4 / 52.4% |
| KPI entrance | 16.9 / 100.1 / 266.3 / 46.5% | 33.2 / 152.4 / 216.8 / 52.0% | 33.2 / 66.5 / 83.5 / 52.9% |
| Idle SVG icons | 33.2 / 66.6 / 133.3 / 51.6% | 25.1 / 124.8 / 333.2 / 50.0% | 33.3 / 76.6 / 116.6 / 57.3% |
| Glass reflection | 16.7 / 16.8 / 150.0 / 1.3% | 16.7 / 33.3 / 133.5 / 6.4% | 16.7 / 17.0 / 50.9 / 2.7% |

### Playback, draws and renderer counters

| CPU | Profile | Dropped / total video frames in marked windows | Draws per four-card idle window | Allocations per trial | End JS heap (median MiB) | CDP task / style / layout (median ms) |
|---|---|---:|---:|---:|---:|---:|
| 1× | Ultra | 31 / 627 | 28, 27, 28 | 5, 5, 5 | 3.35 | 6213 / 1304 / 413 |
| 1× | Balanced | 44 / 621 | 30, 27, 29 | 5, 5, 5 | 3.48 | 6593 / 1330 / 427 |
| 1× | Performance | 11 / 616 | 28, 28, 25 | 5, 5, 5 | 3.34 | 6377 / 1228 / 389 |
| 4× | Ultra | 106 / 624 | 27, 28, 27 | 5, 5, 5 | 3.15 | 17125 / 4273 / 1398 |
| 4× | Balanced | 129 / 647 | 22, 30, 27 | 5, 5, 5 | 3.17 | 18584 / 3986 / 1357 |
| 4× | Performance | 136 / 676 | 29, 32, 29 | 5, 5, 5 | 3.18 | 17803 / 4116 / 1347 |

Allocations occurred on the first live split. The four-card idle windows added zero allocations. The Chromium counters compare the same scripted sequence, with renderer task time in the tested page and the heap reading taken at the end. Heap excludes Canvas and decoder allocations. The raw data includes draw, allocation and video counter deltas by phase, per-trial calibration, and style and layout counts.

The 4× split P95 was 133.4 ms in Ultra and 92.5 ms in Balanced. Performance was 133.3 ms. At 1× the split P95 clustered around 33 ms. Idle live cards were close to 16.7 ms median across profiles. The 4× rotation and reverse percentiles sometimes got worse with smaller buffers. Playback drops also increased in the throttled experimental runs. Later-stage timing differences, including tests after the live Canvas goes inactive, cannot be attributed to its backing size. The results support a reduction in backing-store work and identify a possible split benefit. They leave overall frame smoothness and decoder performance unresolved across devices.

### Chrome traces and independent blur comparisons

The table sums named-stage events from one instrumented 1× trial for each configuration. Raster events are renderer raster worker time. Those totals can overlap main-thread and layout or paint work. Marked elapsed time varies with browser scheduling. Both production rows used the ordinary page, and the experimental rows used the collapsed authorized Inspector.

| Configuration | Marked elapsed (ms) | Style (ms) | Layout (ms) | Paint (ms) | Raster worker (ms) | Renderer main tasks (ms) |
|---|---:|---:|---:|---:|---:|---:|
| Original production | 17,801.9 | 689.0 | 532.8 | 1,125.3 | 429.9 | 5,230.7 |
| Phase 06.2 production | 16,079.6 | 608.4 | 505.1 | 942.5 | 334.9 | 4,278.0 |
| Ultra Inspector | 16,182.6 | 526.1 | 227.5 | 910.3 | 408.8 | 3,509.4 |
| Balanced Inspector | 15,901.4 | 602.4 | 480.7 | 989.3 | 344.8 | 4,335.2 |
| Performance Inspector | 16,012.5 | 690.9 | 485.6 | 1,087.1 | 405.5 | 4,988.1 |

The isolated 4× desktop comparison ran forward and reverse layered gestures twice in alternating order. Balanced remained selected in every run. Each comparison restored one blur maximum from 5 px to 8 px on its own element. The totals below are normalized by the marked overlap duration.

| Gallery / entry maxima | Runs | Paint ms per second | Raster worker ms per second |
|---|---:|---:|---:|
| 5 px / 5 px | 2 | 112.9 | 87.2 |
| 8 px / 5 px | 2 | 122.6 | 143.5 |
| 5 px / 8 px | 2 | 138.9 | 166.8 |

The one-factor probes justify keeping the blur adjustment in the development experiment. Restoring either original desktop value raised combined paint and raster time over both marked directions in this sample. Individual directions were noisy. The probes do not establish a 2 px optimum or a mobile GPU benefit. The original 3 px KPI entrance blur, 5.8 s idle SVG movement and 13 s visibility-gated reflection remain in all profiles. The measured KPI and idle variation did not isolate a consistent benefit for changing those effects. The original fullscreen scroll prompt also retains its transform and opacity animation.

### Legacy browser suite

- Frozen baseline ran all 36 Python browser scripts. 15 passed, 11 exited with errors and 10 hit the harness timeout.
- Candidate ran all 36 Python browser scripts. 14 passed, 11 exited with errors and 11 hit the harness timeout.
- Focused candidate retries passed `beyond-design-isolated.py`, `beyond-slider-isolated.py`, `hero-rows-auto-theme-isolated.py`.
- The standalone tablet retry passed all four viewport and input combinations. The older browser suite is still mixed. The bidirectional fixture hit a timeout on both snapshots. Some scripts exercise retired behavior and others timed out while waiting for the page, transition or fixture. Their logs are retained with the baseline and candidate outcomes. The dedicated browser regression uses the shipped PHP page and current gesture stages.

## Regression and evidence

- All 67 original Node tests passed on the frozen baseline. All 73 Node tests passed with the six new regression tests. PHP lint, `npm run check` and `git diff --check` passed.
- The dedicated real-video Chrome check passed desktop wheel and mobile touch, forward and reverse, rapid selection, visible and layered deferral, immediate safe switching, first-paint backing allocation, modal entry/exit, a simulated hidden tab, resize and orientation, the theme control, Reduced Motion, and the versioned profile export.
- The development-gate test used actual PHP requests with the flag on and off, an unrelated Host and forwarded headers. Ordinary browser navigation did not request the experimental modules.
- Both active videos and both active posters matched the frozen baseline SHA-256 hashes. The four hashes are included in the package.

The local evidence folder contains screenshots, exported Inspector JSON, raw paired samples, Chrome traces, test logs and the scripts used to obtain them. The ZIP preserves the same package. [QA evidence](tests/artifacts/PHASE06.2-QA-EVIDENCE.zip)

## Recommendations and Phase 06.3

- **Ultra** remains the production default and the visual comparison reference.
- **Balanced** is the first manual alternative to evaluate on hardware. It reduces the backing pixels about 28% while retaining more detail than Performance. The 4× split improvement warrants retesting with a controlled device workload.
- **Performance** is useful for stress and visual-trade-off tests. Its smaller backing did not consistently improve the reverse or rotation timing. Keep it as an explicitly selected experiment.

Phase 06.3 needs repeatable production-matched traces on physical mobile and desktop hardware, especially GPU time and video drops. It also needs an independent refresh signal for ambiguous RAF observations and documented visual and responsiveness criteria before any automated decision.
