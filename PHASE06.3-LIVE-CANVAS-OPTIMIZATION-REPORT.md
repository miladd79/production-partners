# Phase 06.3 — Live Canvas Optimization

The reference is the frozen production tree at `977573a`. Both active MP4 files, both poster files and the Ultra backing-store sizes are used throughout the comparison. The quality selector stays manual and confined to the authorized development Inspector.

## What improved

With Chrome’s renderer throttled 4×, the four-card hold rose from **44.2 to 50.6 callbacks/s**. Each of the three pairs improved, from 44.6 to 46.9, 38.7 to 49.4, and 49.3 to 55.6 callbacks/s. Pooled P95 fell from **50.0 to 44.2 ms**, late callbacks fell from **22.0% to 12.0%**, and dropped video frames fell from **93 to 52 out of 931**. The same scene at normal speed was already close to 60 callbacks/s on the tested machine for both desktop and mobile viewport sizes. Both versions had zero dropped video frames in those normal-speed four-card windows.

The gallery-to-cards reverse P95 improved in all three 4× pairs, with a pooled change from 349.9 to 278.4 ms. Split and cards-to-fullscreen P95 rose, and the worst four-card interval rose from 133.2 to 166.7 ms at 4×. Rotation, gallery morph and reverse results varied by condition. The retained implementation has a repeatable benefit for the stressed, sustained four-card workload. The transition pacing targets are still open.

## Findings from the pipeline audit

The 10.3 s matched trace probes each submitted 310 native video-to-master draws and 1,240 master-to-card draws. The video-to-master call accounted for most measured synchronous submission time, falling from 269.1 to 218.7 ms in the instrumented pair. Panel submission totals fell from 40.4 to 31.7 ms. Renderer main-task time rose in that instrumented pair and fell in the principal 4× four-card trials. Chrome reported the same platform `D3D11VideoDecoder` on both revisions, and the steady four-card windows contained no recorded main-thread style, layout or paint work. The sustained cost is concentrated in moving and presenting decoded video through the Canvas path. The probes do not separate texture-transfer, command submission and GPU execution costs for the landing page.

The moving stages have a different cost profile. The split, rotation and reverse traces contain CSS recalculation, layout and paint. An independent mutation probe recorded 1,308 `aria-hidden` writes across the four transitions on the original and 12 on the candidate. The driver also avoids the per-frame track bounds read during automatic transitions. The audited bounds counts include the diagnostic wait loop, which also queried the track. Those counts measure fewer reads and leave wall-clock style and layout savings dependent on the stage.

Chrome's layer inspection found four independent Canvas layers at the four-card stop and attributed the face layers to the 3D scene and backface visibility. The gallery adds layers as captions and imagery become visible. Width and height still drive animated layout. Radius, the fifth-card clip, dynamic shadows, perspective, stacking and backdrop filters remain part of the approved composition. The traces measure the combined work at each stage. They do not attribute independent GPU durations to individual CSS effects. A single trace found 759 GC-related events and 210.2 ms of associated event durations before, versus 504 and 183.1 ms after. Nested trace events can overlap.

## Rendering changes

- **Backing stores.** The master still receives one video-to-Canvas draw over its full backing. Each front-facing card receives a one-to-one slice of that same frame. All writes cover an opaque destination, so the contexts use copy compositing. The operation is set after dimension changes, which reset context state.
- **Resource lifecycle.** The compositor caches the original cover crop until the decoded size, stage geometry or profile changes. Each panel checks its backing and reveals its surface on its first successful paint for that geometry. A newly visible front can use the matching slice of the existing master without repainting other cards. Video-frame callbacks from cancelled playback runs are ignored.
- **Scroll geometry.** During an automatic stage transition the driver uses the already measured track origin and the actual scroll position after `scrollTo`. It skips a per-frame track bounds read. Card readiness, inert state and ARIA updates occur when their visual threshold changes. The width, height, radius, shadow, clip and rotation calculations retain their existing interpolation. Native scrolling and resize continue to resolve position from actual track geometry.
- **Diagnostics.** The Inspector export retains its existing report and includes successful master and panel draw counters. The performance measurement harness is separate from the page and adds its own clock only during tests.

## Alternatives

| Experiment | Architecture and decision |
|---|---|
| A. Opaque copy with a retained master | Uses the approved two-stage crop and the same sRGB Canvas contexts. The production candidate applies full-surface copy compositing and removes repeated geometry and DOM work. |
| A. Offset blit | Blits from the full master at negative slice offsets. The viewport clips each backing to its existing dimensions. This experiment is kept in the QA harness. |
| B. Direct video-to-panel draws | Maps each panel slice back into the original video rectangle and samples the media separately for each front. During a live mask change the probe redraws the facing siblings together because there is no retained master from which to fill a missing slice. This experiment is kept in the QA harness. |
| C. Transferable master image | Publishes an `OffscreenCanvas` snapshot as an `ImageBitmap` and keeps the snapshot for revealed fronts. Every published frame transfers its backing and closes the preceding bitmap. This experiment is kept in the QA harness. |
| C. One shared video texture | An isolated WebGL2 probe tests uploading the original native video to a shared texture. A shared texture could feed a renderer that owns all four cards. Existing CSS gives each card an independent 3D transform, clip, shadow and accessible element. Keeping them with one WebGL surface would require reconstructing the composition and blending. The probe is kept in the QA harness. |

The direct and offset paths matched sampled live card pixels in Chrome. The direct path did not sustain its early four-card timing gains in the repeated 4× run and still needs a separate same-frame strategy for newly exposed fronts. The transferable image path had variable timing and creates new image ownership work every published frame. The retained master supports same-frame slice reuse and has the repeatable stressed playback result shown below.

The WebGL2 probe submitted 147 video frames to one textured quad on Intel UHD Graphics 620 through ANGLE/D3D11. Median synchronous submission was 0.30 ms. The median of 145 valid GPU timer samples was 1.12 ms for the isolated texture pass. A full rewrite would also need the four-card composition and visual checks. The tested Chrome exposed no CSS element-to-background reference for reusing the same drawing surface across the independent cards.

## Measurement method

The principal A/B uses the ordinary PHP page with the Inspector disabled and real, range-served local media. Tests alternate the frozen and working trees. Each run separates native fullscreen, split, a continuous 10.3 s four-card hold, rotation, gallery morph, and both reverse transitions. The harness sends the same wheel or touch gesture at every stop. It records callback intervals, video playback counters and backing-store counters at each stage boundary. An idle gallery sample with video suspended provides the observed RAF reference for late-callback calculations.

Dedicated Inspector trials keep it collapsed or expanded at original quality. Draw-call instrumentation measures synchronous JavaScript submission for the master and each panel independently. Chrome traces report style, layout, paint, renderer raster, compositing and media events where exposed. Their category totals can overlap. A trace event or synchronously returned draw call may finish before GPU execution completes.

## Source changes

| File | Change |
|---|---|
| `assets/js/hero-live-panels.js` | Cached crop, opaque copy, per-panel backing and presentation state, guarded frame callbacks and draw counters |
| `assets/js/hero-controller.js` | Rendering from the driver’s known scroll offset and threshold-based stage attributes |
| `assets/js/hero-stage-scroll.js` | Pass the actual document offset during the existing transition RAF |
| `assets/js/performance-inspector.js` | Export master and panel draw totals |
| `tests/live-canvas-optimization.test.mjs` | Callback lifecycle, row and column first paint and reuse, crop changes at the same timestamp |

## Timing and playback evidence

Each condition pools stage callbacks across the indicated runs. Interval cells show median / P95 / worst in milliseconds, then late callbacks. Late means above 1.5 times that run’s observed gallery reference. Video cells show dropped / counted / estimated presented frames. Draw cells show successful compositions / backing resize count. A composition can use one master draw and several panel draws. The raw summary carries per-run values and the separate draw counters where available.

### Desktop 1440 × 900, 1× CPU

3 baseline and 3 candidate runs. Four-card callback cadence was 60.0 → 60.0 callbacks/s. Fullscreen was 60.0 → 60.0 callbacks/s.

| Stage | Before intervals / late | After intervals / late | Before video | After video | Before draws | After draws |
|---|---:|---:|---:|---:|---:|---:|
| Fullscreen native | 16.7 / 17.0 / 17.4 / 0.0% | 16.7 / 17.1 / 17.5 / 0.0% | 0 / 200 / 200 | 0 / 200 / 200 | 0 / 0 | 0 / 0 |
| Hero split | 16.7 / 52.7 / 399.9 / 27.3% | 16.7 / 66.6 / 83.3 / 30.2% | 13 / 131 / 118 | 17 / 135 / 118 | 57 / 15 | 62 / 15 |
| Four live cards | 16.7 / 16.9 / 17.5 / 0.0% | 16.7 / 17.0 / 17.5 / 0.0% | 0 / 932 / 932 | 0 / 927 / 927 | 932 / 0 | 927 / 0 |
| Card rotation | 33.3 / 66.6 / 200.0 / 66.7% | 33.2 / 66.7 / 83.4 / 56.1% | 10 / 55 / 45 | 4 / 55 / 51 | 49 / 0 | 51 / 0 |
| Gallery morph | 49.9 / 83.3 / 516.7 / 85.4% | 50.1 / 99.8 / 216.5 / 87.8% | 0 / 5 / 5 | 0 / 1 / 1 | 0 / 0 | 0 / 0 |
| Gallery to cards | 49.9 / 83.3 / 250.0 / 78.8% | 33.3 / 80.7 / 166.7 / 67.4% | 15 / 45 / 30 | 7 / 39 / 32 | 38 / 0 | 42 / 0 |
| Cards to fullscreen | 16.7 / 50.0 / 266.4 / 33.0% | 16.7 / 66.6 / 67.2 / 35.1% | 26 / 155 / 129 | 26 / 146 / 120 | 77 / 0 | 67 / 0 |

| Stage | Before task / style / layout (ms per run) | After task / style / layout (ms per run) |
|---|---:|---:|
| Fullscreen native | 247.2 / 32.8 / 0.0 | 246.6 / 32.5 / 0.0 |
| Hero split | 732.4 / 219.5 / 27.0 | 842.4 / 205.3 / 28.3 |
| Four live cards | 1247.2 / 0.0 / 0.0 | 1290.1 / 0.0 / 0.0 |
| Rotation and gallery morph together | 512.7 / 92.2 / 40.9 | 500.1 / 75.6 / 42.4 |
| Gallery to cards | 550.1 / 122.8 / 44.3 | 540.9 / 104.3 / 41.0 |
| Cards to fullscreen | 655.7 / 143.1 / 27.3 | 678.7 / 148.9 / 25.9 |

### Desktop 1440 × 900, 4× CPU

3 baseline and 3 candidate runs. Four-card callback cadence was 44.2 → 50.6 callbacks/s. Fullscreen was 52.1 → 54.6 callbacks/s.

| Stage | Before intervals / late | After intervals / late | Before video | After video | Before draws | After draws |
|---|---:|---:|---:|---:|---:|---:|
| Fullscreen native | 16.7 / 33.3 / 116.7 / 11.5% | 16.7 / 33.3 / 133.1 / 6.6% | 0 / 202 / 202 | 0 / 201 / 201 | 0 / 0 | 0 / 0 |
| Hero split | 50.1 / 233.2 / 449.9 / 87.7% | 83.3 / 289.9 / 500.0 / 78.0% | 55 / 180 / 125 | 47 / 179 / 132 | 36 / 15 | 24 / 15 |
| Four live cards | 16.7 / 50.0 / 133.2 / 22.0% | 16.7 / 44.2 / 166.7 / 12.0% | 93 / 931 / 838 | 52 / 931 / 879 | 839 / 0 | 882 / 0 |
| Card rotation | 66.7 / 200.0 / 233.3 / 79.4% | 83.2 / 193.3 / 266.6 / 86.5% | 48 / 73 / 25 | 42 / 69 / 27 | 24 / 0 | 26 / 0 |
| Gallery morph | 116.7 / 323.4 / 416.8 / 100.0% | 133.3 / 404.0 / 449.8 / 100.0% | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 | 0 / 0 |
| Gallery to cards | 83.4 / 349.9 / 399.8 / 76.4% | 83.3 / 278.4 / 499.9 / 77.6% | 33 / 73 / 40 | 29 / 76 / 47 | 18 / 0 | 20 / 0 |
| Cards to fullscreen | 66.7 / 243.2 / 299.9 / 81.5% | 83.2 / 300.0 / 433.2 / 78.2% | 86 / 168 / 82 | 106 / 185 / 79 | 33 / 0 | 32 / 0 |

| Stage | Before task / style / layout (ms per run) | After task / style / layout (ms per run) |
|---|---:|---:|
| Fullscreen native | 1933.9 / 232.0 / 0.0 | 1387.6 / 175.0 / 0.0 |
| Hero split | 1892.6 / 452.3 / 91.9 | 1938.6 / 433.4 / 71.8 |
| Four live cards | 7925.1 / 0.0 / 0.0 | 7256.7 / 0.0 / 0.0 |
| Rotation and gallery morph together | 2032.0 / 502.5 / 167.5 | 2505.7 / 420.7 / 216.5 |
| Gallery to cards | 2278.3 / 594.9 / 147.4 | 1943.0 / 407.2 / 169.5 |
| Cards to fullscreen | 1818.1 / 378.8 / 105.1 | 2023.4 / 415.5 / 125.2 |

### Mobile viewport 390 × 844, 1× CPU

2 baseline and 2 candidate runs. Four-card callback cadence was 60.0 → 60.0 callbacks/s. Fullscreen was 60.0 → 60.0 callbacks/s.

| Stage | Before intervals / late | After intervals / late | Before video | After video | Before draws | After draws |
|---|---:|---:|---:|---:|---:|---:|
| Fullscreen native | 16.7 / 17.0 / 18.5 / 0.0% | 16.7 / 17.1 / 17.4 / 0.0% | 0 / 133 / 133 | 0 / 134 / 134 | 0 / 0 | 0 / 0 |
| Hero split | 16.7 / 66.7 / 283.3 / 23.4% | 16.7 / 66.8 / 116.5 / 33.1% | 15 / 84 / 69 | 18 / 88 / 70 | 30 / 10 | 39 / 10 |
| Four live cards | 16.7 / 16.9 / 17.9 / 0.0% | 16.7 / 17.0 / 17.4 / 0.0% | 0 / 621 / 621 | 0 / 619 / 619 | 621 / 0 | 619 / 0 |
| Card rotation | 49.9 / 96.6 / 116.7 / 68.9% | 49.9 / 100.0 / 116.7 / 70.0% | 11 / 36 / 25 | 9 / 28 / 19 | 24 / 0 | 19 / 0 |
| Gallery morph | 33.5 / 116.6 / 150.1 / 67.7% | 50.0 / 100.1 / 116.5 / 86.2% | 0 / 0 / 0 | 0 / 0 / 0 | 0 / 0 | 0 / 0 |
| Gallery to cards | 33.4 / 99.9 / 116.6 / 72.5% | 50.0 / 100.1 / 150.0 / 73.5% | 8 / 26 / 18 | 9 / 24 / 15 | 19 / 0 | 18 / 0 |
| Cards to fullscreen | 16.7 / 66.7 / 99.9 / 32.0% | 16.8 / 83.3 / 100.0 / 40.4% | 17 / 96 / 79 | 23 / 94 / 71 | 44 / 0 | 41 / 0 |

| Stage | Before task / style / layout (ms per run) | After task / style / layout (ms per run) |
|---|---:|---:|
| Fullscreen native | 252.7 / 32.9 / 0.0 | 263.7 / 34.5 / 0.0 |
| Hero split | 501.2 / 138.2 / 13.9 | 672.0 / 190.3 / 19.6 |
| Four live cards | 1144.6 / 0.0 / 0.0 | 1422.0 / 0.0 / 0.0 |
| Rotation and gallery morph together | 337.6 / 58.7 / 26.0 | 402.4 / 53.6 / 29.8 |
| Gallery to cards | 424.1 / 83.9 / 35.8 | 438.5 / 79.6 / 37.3 |
| Cards to fullscreen | 494.4 / 138.4 / 19.6 | 471.6 / 123.9 / 19.3 |

### Memory and garbage collection

| Condition | End-of-card JS heap before (MiB, median) | End-of-card JS heap after (MiB, median) |
|---|---:|---:|
| Desktop 1440 × 900, 1× CPU | 2.29 | 2.20 |
| Desktop 1440 × 900, 4× CPU | 2.09 | 1.92 |
| Mobile viewport 390 × 844, 1× CPU | 1.96 | 1.96 |

JavaScript heap snapshots exclude the decoder, Canvas surfaces and GPU backing. Canvas dimensions and resize counts are reported separately.

### Rendering experiments

| Variant | CPU | Runs | Four-card P95 (ms per run) | Split P95 (ms per run) | Rotation P95 (ms per run) | Reverse gallery P95 (ms per run) |
|---|---:|---:|---:|---:|---:|---:|
| Original master | 1× | 1 | 17.1 | 146.9 | 35.1 | 113.1 |
| Original master | 4× | 1 | 33.3 | 119.1 | 156.6 | 155.0 |
| Opaque copy only | 1× | 1 | 17.2 | 50.3 | 34.1 | 49.7 |
| Opaque copy only | 4× | 1 | 17.0 | 80.8 | 65.8 | 70.3 |
| Offset blit | 1× | 1 | 17.0 | 50.5 | 34.0 | 49.9 |
| Offset blit | 4× | 1 | 17.1 | 87.6 | 79.4 | 133.0 |
| Direct video | 1× | 2 | 17.0 / 16.9 | 38.5 / 45.1 | 33.7 / 53.5 | 49.6 / 97.5 |
| Direct video | 4× | 2 | 17.1 / 50.0 | 139.9 / 105.0 | 66.6 / 119.4 | 66.7 / 163.4 |
| Transferable master | 1× | 1 | 16.9 | 66.7 | 50.0 | 83.5 |
| Transferable master | 4× | 2 | 17.0 / 50.0 | 151.7 / 262.4 | 91.5 / 80.7 | 116.7 / 143.3 |

These exploratory runs isolate the drawing path. Earlier experiment trials ran while the legacy baseline suite was active. The main alternating comparisons ran separately. Candidate retention uses the principal trials and visual checks.

### Inspector overhead and renderer trace

| Inspector | Revision | Four-card callbacks/s | Four-card P95 (ms) | Four-card main-thread task (ms) |
|---|---|---:|---:|---:|
| Collapsed | Before | 59.8 | 17.0 | 1174.7 |
| Collapsed | After | 58.5 | 17.3 | 1918.6 |
| Expanded | Before | 60.0 | 17.1 | 1335.2 |
| Expanded | After | 60.0 | 16.8 | 1037.3 |

Single Inspector runs characterize the overhead qualitatively. Inspector stage windows remain bounded while the independent sampler holds the four cards for 10.3 seconds.

| Revision | Four-card master draw submissions | Master synchronous total (ms) | Panel draw submissions | Four panels synchronous total (ms) | Track reads during split and both reverse directions |
|---|---:|---:|---:|---:|---:|
| Before | 310 | 269.10 | 1240 | 40.40 | 130+211+187 |
| After | 310 | 218.70 | 1240 | 31.70 | 63+57+75 |

| Trace | Stage | Style / layout / paint / raster worker (ms) | Renderer main tasks (ms) | Compositor draws / GPU channel requests / GPU raster commands / D3D decode events |
|---|---|---:|---:|---:|
| native-after | Fullscreen native | 32.3 / 0.0 / 0.0 / 0.0 | 272.0 | 134 / 7 / 0 / 201 |
| native-after | Hero split | 153.2 / 24.4 / 189.9 / 35.0 | 673.8 | 67 / 475 / 340 / 112 |
| native-after | Four live cards | 0.0 / 0.0 / 0.0 / 0.0 | 1213.0 | 310 / 818 / 1554 / 929 |
| native-after | Card rotation | 28.4 / 41.1 / 113.0 / 17.0 | 418.1 | 35 / 593 / 353 / 69 |
| native-after | Gallery morph | 46.2 / 8.7 / 73.1 / 27.5 | 153.3 | 9 / 148 / 133 / 2 |
| native-after | Gallery to cards | 138.0 / 48.6 / 239.9 / 34.1 | 682.1 | 59 / 802 / 611 / 53 |
| native-after | Cards to fullscreen | 141.6 / 36.0 / 244.4 / 38.6 | 843.2 | 75 / 851 / 576 / 155 |
| native-before | Fullscreen native | 26.8 / 0.0 / 0.0 / 0.0 | 229.9 | 134 / 13 / 0 / 200 |
| native-before | Hero split | 164.9 / 27.9 / 171.5 / 87.2 | 708.7 | 69 / 398 / 374 / 111 |
| native-before | Four live cards | 0.0 / 0.0 / 0.0 / 0.0 | 1116.9 | 310 / 786 / 1550 / 929 |
| native-before | Card rotation | 32.1 / 28.8 / 95.0 / 15.6 | 361.4 | 43 / 518 / 411 / 69 |
| native-before | Gallery morph | 40.6 / 11.1 / 64.1 / 15.3 | 157.5 | 17 / 157 / 214 / 0 |
| native-before | Gallery to cards | 127.1 / 46.5 / 195.3 / 37.0 | 638.3 | 115 / 907 / 1155 / 59 |
| native-before | Cards to fullscreen | 103.6 / 27.7 / 176.2 / 22.2 | 581.5 | 91 / 539 / 717 / 155 |

## Regression outcomes

- Frozen baseline browser suite ran 36 scripts. 20 passed, 9 exited with errors and 7 hit the harness timeout.
- Candidate browser suite ran 36 scripts. 19 passed, 9 exited with errors and 8 hit the harness timeout.
- Focused retry still had failures for candidate-phase06.1.2-bidirectional-scroll.py, baseline-phase06.1.2-bidirectional-scroll.py, candidate-portfolio-isolated.py, baseline-portfolio-isolated.py, candidate-why-partner-copy-isolated.py.

The two snapshots both timed out in the synthetic bidirectional fixture. The actual landing-page wheel and touch check passed on the candidate. The older stage-scroll fixture still asserts manual rotation, and its assertion failed on both snapshots with automatic rotation already enabled. The portfolio fixture initially declined to run against populated media folders. Fresh isolated copies with an empty fixture folder reached the modal, then both waited for the obsolete collection control. Neither repeat changed an assertion or touched the approved media.

The Why Partner copy retry passed at 1440 and 390 px. At 320 px it observed no active animation at the assertion that expected a 300 ms animation for the section heading. This fixture mounts only the Why Partner modules, and its source dependencies are unchanged by Phase 06.3.

The active worktree switched to `feature/phase07-how-we-work` during final verification. The four measured Phase 06.3 runtime files matched the isolated candidate after line-ending normalization. The real-video Chrome regression also passed on the active branch. The isolated Phase 06.3 suite passed all 78 Node tests. The active branch passed 88 of 89. Its separate How We Work test requires `hww-install-corner-4` to be first in a class list where it currently follows `hww-install-corner`. That section and its test were left as found.

## Visual regression evidence

Chrome captures used the original video paused at media time 2.25 s and exact matching scroll poses. All sampled card rectangles and all populated live Canvas SHA-256 hashes matched on both viewports. Five full-page captures matched pixel for pixel on each viewport. Across all remaining captures, the largest mean absolute difference was 0.065 on a 0–255 RGB scale. The measurement archive contains the per-pose differences. Screenshots compare rendering separately from the timed tests, which keep the media playing.

| Pose | Desktop before | Desktop after | Mobile before | Mobile after |
|---|---|---|---|---|
| Split | [PNG](tests/artifacts/phase06.3/screenshots/visual-desktop-reuse-01-0.26.png) | [PNG](tests/artifacts/phase06.3/screenshots/visual-desktop-production-01-0.26.png) | [PNG](tests/artifacts/phase06.3/screenshots/visual-mobile-reuse-01-0.26.png) | [PNG](tests/artifacts/phase06.3/screenshots/visual-mobile-production-01-0.26.png) |
| Four live cards | [PNG](tests/artifacts/phase06.3/screenshots/visual-desktop-reuse-02-0.4.png) | [PNG](tests/artifacts/phase06.3/screenshots/visual-desktop-production-02-0.4.png) | [PNG](tests/artifacts/phase06.3/screenshots/visual-mobile-reuse-02-0.4.png) | [PNG](tests/artifacts/phase06.3/screenshots/visual-mobile-production-02-0.4.png) |
| Rotation | [PNG](tests/artifacts/phase06.3/screenshots/visual-desktop-reuse-03-0.55.png) | [PNG](tests/artifacts/phase06.3/screenshots/visual-desktop-production-03-0.55.png) | [PNG](tests/artifacts/phase06.3/screenshots/visual-mobile-reuse-03-0.55.png) | [PNG](tests/artifacts/phase06.3/screenshots/visual-mobile-production-03-0.55.png) |
| Gallery | [PNG](tests/artifacts/phase06.3/screenshots/visual-desktop-reuse-05-1.png) | [PNG](tests/artifacts/phase06.3/screenshots/visual-desktop-production-05-1.png) | [PNG](tests/artifacts/phase06.3/screenshots/visual-mobile-reuse-05-1.png) | [PNG](tests/artifacts/phase06.3/screenshots/visual-mobile-production-05-1.png) |
| Reverse to cards | [PNG](tests/artifacts/phase06.3/screenshots/visual-desktop-reuse-07-0.4.png) | [PNG](tests/artifacts/phase06.3/screenshots/visual-desktop-production-07-0.4.png) | [PNG](tests/artifacts/phase06.3/screenshots/visual-mobile-reuse-07-0.4.png) | [PNG](tests/artifacts/phase06.3/screenshots/visual-mobile-production-07-0.4.png) |

The dedicated Chrome test uses the real PHP page and both approved video sources. It checks desktop wheel and mobile touch going forward and backward, initial Canvas paint, profile restore, theme switching, motion preferences, orientation, the portfolio modal, a simulated hidden tab, and profile-specific JSON. Node tests independently exercise cached-frame reuse, crop recalculation and a failed first paint. All 78 Node tests passed. PHP lint and the portfolio image discovery test passed.

The QA package preserves screenshots, trace streams, raw stage measurements, summarized data, exports, test logs and the scripts used to collect them. The scripts use Chrome, Playwright and the repo’s PHP entry point. For a baseline rerun, materialize `977573a` at the scripts’ sibling `baseline` directory. [QA ZIP](tests/artifacts/PHASE06.3-QA-EVIDENCE.zip)

## Remaining work and device scope

The next measurable bottlenecks are the long-tail Split and cards-to-fullscreen intervals and gallery morph paint. Under throttling the morph had very few sampled callbacks, so its percentiles are sensitive to individual stalls. The real-session four-card P95 in the brief did not reproduce at normal speed on the test host. GPU channel and raster events represent command activity in Chrome. Shader timer results here belong to the isolated WebGL probe. Neither establishes GPU time for the full landing page.

Desktop and emulated mobile runs used Windows Chrome 158 on the same host. Renderer throttling does not emulate a phone GPU, decoder, power mode or thermal behavior. Physical mobile playback and device-specific transition pacing remain unverified.
