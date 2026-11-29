# Phase 06.0 — Full Landing Performance, Motion & Code Optimization

I as Idea · Production Partners Landing Page · 29 November 2026

## A. Executive summary

The starting files contain Phase 05.7. `git apply --reverse --check` accepted the adjacent Phase 05.7 patch, and the active code contained the responsive row layout, single-swipe gallery transition and theme-bound stage colors. The folder is a source copy without `.git` metadata. The baseline was copied outside the project before production files were edited and served from an explicit PHP document root.

- The hero had two scroll notification paths. ScrollTrigger duplicated the native scroll listener, and no current animation used the GSAP timeline. The page now uses the existing native driver exclusively.
- A reversal could force the live-card compositor to redraw its master and every front on the same decoded frame. The compositor now caches the partition rectangles and copies only a newly visible slice when the latest composed frame still applies. Replacing the video source invalidates that frame. A late play rejection from an old source can no longer block autoplay for the new source.
- A dot click or slider swipe could be dropped during a crossfade. The controller now honors the latest explicit selection after the current fade. The PHP-served fixture reproduced the dropped click on Phase 05.7 and passed on Phase 06.0.
- Kinetic observers and event listeners stayed registered after their final reveal. They now detach when the last target settles. Portfolio thumbnail clicks and errors use dialog-level delegation, so an error on a detached thumbnail cannot alter the next opening.
- The missing favicon generated a second landing-page response in PHP's development server. An inline empty favicon suppresses that request with the existing blank tab icon. The scroll restoration boot is inlined before the body so first-paint behavior does not depend on another blocking fetch.

## B. File-by-file changes

| File | Change and reason | Verification |
| --- | --- | --- |
| `index.php` | Inline the existing early scroll boot. Remove the two redundant vendor requests from runtime markup. Suppress the implicit favicon request. | Request comparison, repeated reloads, native input, responsive matrix and PHP lint. |
| `components/hero.php` | Use the configured poster breakpoint on all four fallback strips as well as the hero. This aligns poster selection when the configuration changes. | Native video, source selection and row/column crop tests. The current breakpoint remains 800 CSS px. |
| `assets/js/main.js` | Declare the hero and portfolio module imports in the entry graph so the browser can start fetching both without waiting for hero setup. Existing entrance and controller setup order is preserved. | First-paint fallback, real PHP startup, keyboard navigation and repeated dialog tests. |
| `assets/js/hero-controller.js` | Remove duplicate ScrollTrigger setup and refresh. Cache card elements and focal coordinates. Keep video UI writes tied to state changes. Suspend playback for a modal or hidden tab and release stack blur once scrolling passes a full-height overlap. | Native stage sequences, gallery return, source switch, video lifecycle and matched layout captures. |
| `assets/js/hero-live-panels.js` | Cache size-dependent slices, reuse the latest master on a same-frame face change, and avoid repeated visibility writes. Stop frame scheduling during a pause, hidden document or inactive face state. | Tests count exact master and face draws, verify integral row partitioning, check no scroll-time allocations and invalidate equal timestamps on source changes. |
| `assets/js/hero-media.js` | Scope decoded readiness, play results and restore-time events to the current source. Release obsolete seek listeners when replacing or destroying a source. | A simulated rejected play from a replaced source and real desktop → mobile → desktop source switching at fullscreen. |
| `assets/js/beyond-slider.js` | Retain the latest manual selection during a fade and clear a queued selection on tab deactivation. Skip fade work while a modal covers the slider. | Before/after reproduction with the real editorial slider and existing slider fixtures. |
| `assets/js/kinetic-text.js` | Disconnect trigger and exit observers and release the listeners once all targets are complete. | Existing reveal tests, no-JS and reduced-motion checks, settled visual captures. |
| `assets/js/portfolio.js` | Delegate photo actions and thumbnail errors to the active dialog. Remove the pair of listener closures per thumbnail and isolate delayed errors from subsequent opens. | Portfolio view, failure, keyboard and zoom fixtures, plus repeated modal cycles and heap checks. |
| `assets/css/main.css` | Remove the default `will-change: auto` from hero title lines. Pause the scroll cue behind other stages, a modal, a hidden tab, or the decorative motion preference. | Header and hero screenshot comparison. |
| `assets/css/kinetic-text.css` | Remove the duplicate `.bd-partner { overflow: clip }` declaration. `beyond-design.css` already applies it. | Mayhew captures and existing editorial layout checks. |
| `tests/entrance-first-paint.py`, `tests/first-paint-stability.py` | Preserve or omit the inline boot script in the intended first-paint fixtures. Their assertions remain in place. | Both passed after the fixture update. |
| `tests/gallery-return-isolated.py` | Wait for the documented rendered depth before reading geometry and verify the filter releases past a fully covered boundary. | Existing blur, stack, focus and return assertions retained. |
| `tests/portfolio-isolated.py` | Dispatch a delayed error against a detached thumbnail after reopening the same project. | Regression for stale event isolation. |
| `tests/hero-native-video.test.mjs` | Add regression coverage for same-frame reversal, source invalidation and interrupted play. | 56 Node tests passed. |
| `tests/phase06-browser.py` | Add PHP-served responsive, wheel, touch, motion, slider and dialog regression coverage. | Executed on Chrome with real local assets. |
| `tests/phase06-performance.py` | Add reproducible Chrome performance sampling and matched screenshots. | Executed against both the saved baseline and the current site. |

## C. Before and after performance

Three fresh Chrome contexts per viewport and revision. The full Chrome workload covered startup, native video, input-driven split/rotation/gallery/reverse/overlap, dialog, slider, KPI, theme and page scroll. Values are medians unless marked worst. Resource Timing bytes cover requests completed during startup. The large, still-streaming MP4 bodies are outside that byte total.

| Startup or lab metric | Desktop 05.7 | Desktop 06.0 | Phone 05.7 | Phone 06.0 |
| --- | ---: | ---: | ---: | ---: | ---: |
| FCP, ms | 2,252 | 1,652 | 1,748 | 1,460 |
| LCP at startup snapshot, ms | 2,252 | 1,652 | 1,748 | 1,460 |
| Completed subresource entries | 34 | 30 | 34 | 30 |
| Transferred bytes incl. document | 2,509,877 | 2,260,228 | 1,956,087 | 1,706,438 |
| HTML body bytes | 134,251 | 137,577 | 134,251 | 137,577 |
| Worst LCP in measured startup runs, ms | 4,572 | 1,876 | 1,804 | 2,648 |
| CLS | 0 | 0 | 0 | 0 |
| Startup TBT estimate, ms | 152 | 196 | 216 | 152 |
| Startup blocking worst, ms | 536 | 229 | 277 | 478 |
| Startup long tasks | 4 | 4 | 3 | 4 |
| TaskDuration, ms | 772.1 | 790.5 | 946.1 | 738.4 |
| ScriptDuration, ms | 115.2 | 110 | 142.3 | 100.9 |
| RecalcStyleDuration, ms | 137.3 | 139.7 | 182.3 | 122 |
| LayoutDuration, ms | 169.3 | 182.3 | 170.9 | 156.3 |
| LayoutCount | 52 | 45 | 49 | 44 |
| Nodes | 1,329 | 1,326 | 1,316 | 1,313 |
| JSHeapUsedSize | 2,034,880 | 1,725,116 | 2,090,992 | 1,773,800 |
| Event Timing p95, ms¹ | 488 | 536 | 424 | 456 |
| Worst recorded Event Timing, ms¹ | 1,176 | 752 | 688 | 856 |

¹ Synthetic Event Timing entries above the 16 ms observer threshold include presentation delay. These values are lab samples. Field INP was unavailable. CDP task time is renderer work, measured in milliseconds rather than operating-system CPU or GPU utilization.

| Interaction | Desktop RAF p95 / worst, ms | Desktop renderer task, ms | Phone RAF p95 / worst, ms | Phone renderer task, ms |
| --- | --- | --- | --- | --- |
| fullscreen | 16.8 / 17.3 → 16.8 / 17 | 112.6 → 89 | 16.9 / 17.2 → 16.9 / 33.4 | 94 → 109.3 |
| split | 55.7 / 300 → 100 / 266.7 | 848.3 → 624.8 | 83.9 / 383.3 → 66.9 / 399.9 | 684.8 → 472 |
| liveCards | 17 / 32.9 → 16.8 / 20.3 | 155.6 → 80.5 | 16.9 / 17.7 → 16.9 / 28.8 | 200 → 134 |
| rotation | 50 / 266.7 → 83.2 / 150.1 | 289.5 → 81 | — | — |
| gallery | 100 / 200.2 → 100 / 166.8 | 204.6 → 322.3 | 149.9 / 300.3 → 133.7 / 299.9 | 426.7 → 528 |
| modal | 17 / 233.3 → 17.1 / 100 | 506 → 376.3 | 50 / 166.2 → 50 / 199.7 | 338 → 407.6 |
| reverse | 66.6 / 317.3 → 66.6 / 99.7 | 563 → 539.5 | 66.7 / 100.1 → 66.8 / 149.7 | 411.1 → 483.3 |
| layered | 250.1 / 400.3 → 200.1 / 333.1 | 459.7 → 276.7 | 166.7 / 316.6 → 166.7 / 250.2 | 490 → 521.7 |
| slider | 17.2 / 499.5 → 16.8 / 416.6 | 1,659.8 → 638.8 | 17.1 / 499.2 → 17 / 499.8 | 1,179.7 → 832.6 |
| kpi | 32.7 / 450.1 → 17 / 150 | 1,335 → 899.6 | 17.1 / 66.9 → 17 / 166.7 | 1,139 → 976.7 |
| theme | 33.4 / 783.2 → 16.9 / 33.3 | 597.3 → 256 | 16.9 / 33.7 → 17 / 33.4 | 376 → 317 |
| pageScroll | 17 / 83.5 → 16.8 / 100.1 | 340.3 → 125.6 | 17 / 100 → 17 / 116.7 | 388.8 → 179.3 |

Long frame intervals capture scheduling gaps visible to the RAF sampler. The software QA workload had outliers around the layer transition and test-server delivery. The table preserves the worst observations and the run JSON includes script, style, layout, long tasks and video counters for each interaction.

| Video QA | Desktop 05.7 → 06.0 | Phone 05.7 → 06.0 |
| --- | --- | --- |
| Fullscreen | 0/24 frames, 0 allocations → 0/24 frames, 0 allocations | 0/24 frames, 0 allocations → 0/25 frames, 0 allocations |
| Split | 7/52 frames, 5 allocations → 7/42 frames, 5 allocations | 7/40 frames, 5 allocations → 7/41 frames, 5 allocations |
| Steady four-card video | 0/24 frames, 0 allocations → 0/23 frames, 0 allocations | 0/25 frames, 0 allocations → 0/27 frames, 0 allocations |
| Gallery | 0/0 frames, 0 allocations → 0/0 frames, 0 allocations | 7/25 frames, 0 allocations → 8/25 frames, 0 allocations |

One Chrome DevTools trace through desktop split and initial card playback recorded Paint task sums of 191.59 → 190.15 ms and RasterTask sums of 34.22 → 98.61 ms. Compositor dropped-frame events were 46 → 52. One trace cannot establish a GPU improvement.
- 1440px reload sample, FCP in ms. Cold 1148 → 940. Two warm navigations [1944, 1152] → [1032, 820]. Each picked one matching video and poster at startup.
- 390px reload sample, FCP in ms. Cold 888 → 604. Two warm navigations [940, 828] → [548, 1356]. Each picked one matching video and poster at startup.

This batch alternated the two revisions under one range-capable loopback harness. Median desktop and phone LCP improved. Mobile had a 2.65 s worst startup. Startup CLS was zero in all six optimized runs. Both settled video states were around a 17 ms RAF p95. Transition pacing and the synthetic interaction sample remain mixed. Earlier PHP development-server runs are included to show sensitivity to test load and server behavior.

## D. Animation and scroll audit

| System | Audit and result |
| --- | --- |
| First paint and Stage 01 | The inline preview is still available while the WebP and video load. Native video waits for first presentation before replacing the poster. Three navigations per desktop and phone case retained the correct poster, source, header dimensions and `scrollY = 0`. Those checks cover layout and source selection. They do not establish pixel-level continuity across every frame during a physical-device reload. |
| Stage 01 → Stage 02 | The same decoder supplies a single cover-cropped master. The sliced axis is divisible by four backing-store pixels. Desktop displays four column fronts with Y rotation. Touch tablets and phones display four rows with X rotation. The live test checked all four canvases and the backing allocation counter. |
| Stage 02 → Stage 03 | Desktop retained fractional wheel input and the sequential manual band. On the 390 × 844 phone and the 1194 × 834 tablet, one touch swipe from the split stage completed the gallery. The five gallery cards were ready afterward. |
| Reverse transitions | The full-page suite returned from Beyond the Design to the gallery with a large wheel burst, reversed the gallery transition and merged back to the fullscreen video during alternating input. Touch reversal from the gallery to fullscreen passed. Standalone return tests exercise the scroll guard independently. |
| Layered gallery exit | A fresh input drove native scroll into the existing stack on desktop, phone and tablet. Blur and fade are applied during the visible overlap. Past the fully covered end state the filter is released. A shorter overlap keeps the original falloff to preserve any exposed area. |
| Text and Element Reveal | Audited the Beyond editorial headline and small text, Mayhew, service strip, Why Partner, Capabilities and dialog title/note. Existing early and normal thresholds, heading masks, resize behavior and focus fallbacks remain in use. The structural one-shot observer already cleaned itself up. Kinetic now has the same lifecycle. |
| Glass, material typography and icons | The scroll cue now pauses behind other stages, dialogs and hidden tabs. Glass uses a visible-only CSS reflection. Material typography uses its own visibility/resize guard and pauses offscreen. KPI icons use visible-only CSS animation. The decorative motion switch and reduced-motion preference continue to govern these effects. |
| KPI assembly | The four cards already share one count-up RAF. The existing controller cancels or settles on visibility, resize and motion-preference changes. Numbers, stagger, masks, plus marks, icons and hover treatments were checked without changing animation durations. |
| Beyond and Capabilities sliders | The four instances reuse the shared controller. Visibility, focus, hover, gestures, broken-image fallback and local discovery remain in that controller. Each instance has its own position and dwell. |
| Portfolio Explorer | Desktop shared-element expansion and mobile/tablet sheet retain their existing breakpoints. Exercised focus, scroll locking, Escape and resize on the live page. Fixtures are needed for zoom, image navigation, collection view and shared-element expansion with real photos. |
| Header, theme and hover | Theme changes retained header height across the viewport matrix. The existing early theme bootstrap, theme-scoped red tokens and hover transforms remained in use. Keyboard activation of the gallery link worked through the actual hero navigation. |

## E. CSS and spacing

The stylesheet audit covered the base layout, tokens, typography, responsive rules, section styles, portfolio and debug styles. The two duplicate/default declarations in the file list are the only removals. The active cascade and media queries still govern the layout in both themes. No spacing correction was justified by the measured bounds or matched captures. In particular, the gap around the centered gallery, the deliberate editorial negative space and horizontal scroll strips retained their intended geometry.

| Source or delivery total | Phase 05.7 | Phase 06.0 |
| --- | ---: | ---: |
| CSS source, including debug | 95,863 B | 96,053 B |
| Project JavaScript source, including opt-in and archived modules | 200,702 B | 203,010 B |
| JavaScript on the observed startup path, including inline boot and runtime vendors | 282,018 B | 167,734 B |

All media, image, font and vendor files matched the original snapshot by SHA-256. The runtime footprint decreased even though the authored JavaScript grew to cover the verified lifecycle and input cases.

## F. JavaScript, PHP and media loading

- Native scroll, the stage input controller and the video frame callback have distinct entry points. The stage advances from the actual document scroll position. The video callback begins with a ready, playing video and visible front faces. The master stays within the existing 1920-pixel cap on its long edge and uses the same focal point and backing resolution.
- Deferred scene modules share their imported dependencies through the browser module cache. The early inline theme and scroll boot stay before the body. The optional debug path stays local. The archived Flip Tiles adapter, bundled GSAP files and installation tooling remain on disk for historical patches and tests.
- PHP discovers the editorial, service and portfolio files on each render. The existing scanner guards path types, encodes individual URL segments and chooses the portfolio cover before ordinary images. No persistent discovery cache was introduced. Existing high-priority poster/fonts and lazy editorial images are still selected by the same markup rules.
- The checked-in assets include a ~39.1 MB desktop MP4 and ~20.2 MB mobile lite MP4. A local range request returned `200` and the full content length under PHP's built-in development server. Production byte ranges, caching and real-world delivery still require measurement on the eventual host.

## G. Responsive test matrix

| Group | CSS viewports tested | Input and result |
| --- | --- | --- |
| Desktop, full | 2560 × 1440, 1920 × 1080, 1920 × 842, 1440 × 900, 1366 × 768, 1280 × 720 | Chrome. Four columns, no document overflow, stable header height in both themes, gallery and dialog usable. Wheel, fractional wheel bursts and keyboard exercised at 1440 × 900. |
| Desktop, compact | 1536 × 705, 1366 × 625, 1280 × 550 | Chrome. Compact four-column layout, no document overflow, stable theme switch and dialog within viewport. |
| Tablet | 1366 × 1024, 1194 × 834, 1024 × 768, 834 × 1194, 768 × 1024 | Chrome touch emulation. Row axis, both themes and dialog within viewport. Stage gestures and repeated modal checks at 1194 × 834. |
| Phone | 430 × 932, 390 × 844, 375 × 812, 360 × 800, 320 × 568 | Chrome touch emulation. Row axis, both themes and no document overflow. Single-swipe, reverse, focus and repeated modal checks at 390 × 844. |
| Landscape phone | 844 × 390, 932 × 430 | Chrome touch emulation. Short-height static fallback, theme switch and dialog usable. |
| Real browser zoom | 80%, 90%, 100%, 110%, 125%, 150%, 200% | Chromium per-tab zoom via `chrome.tabs.setZoom`; returned zoom and DPR verified. Full through 100%, compact at 110–150%, static at 200%. Zero document overflow and an in-viewport dialog at each zoom. |
| Fallback | Reduced motion and JS disabled in separate Chrome contexts | The headings, section copy, KPI and capabilities remained visible. Reduced motion selected the static gallery and omitted the video source. |

The shared header and Capabilities tabs use the approved 1024 CSS px breakpoint. At 1194 × 834 and 1366 × 1024 touch viewports, the existing desktop header and vertical Capabilities tabs coexist with the touch-specific hero rows and Portfolio Bottom Sheet.

## H. Visual regression

Compared 72 before/after PNG pairs at 1440 × 900, 1280 × 550, 1194 × 834 touch and 390 × 844 touch in light and dark. Captures used matched focal assets and downloaded fonts, equivalent navigation and settled progress. Covered hero, split, gallery, Beyond, Mayhew, KPI, capabilities, footer and dialog.

71 pairs were pixel-identical. The evidence contains the per-image pixel differences. A stable poster path makes the hero assets comparable frame-for-frame. Moving decoded video, live-frame geometry and native media behavior were validated in separate runs.

The paired capture used locally fulfilled PHP markup and resources, paused slider autoplay and waited for the opening dialog animations to settle. The paired section geometry and content were equivalent at the tested stops. The single differing light desktop dialog frame had a mean RGB-channel difference of 0.0009 on a 0–255 scale.

[QA evidence archive](<C:/Users/root/AppData/Local/Temp/pp-phase06-844ed7e8/PHASE06.0-QA-EVIDENCE.zip>)

## I. Remaining issues and limitations

- Physical iOS/Android phones, tablets and precision touchpads require on-device confirmation. CDP touch and fractional wheel events cover the browser input paths. OS inertial input, mobile browser chrome, safe-area hardware insets and hardware video decoding vary by device.
- The local snapshot has empty live capability and portfolio folders. The eight Beyond editorial photographs and both active hero video/poster pairs are present. The optional full-quality mobile MP4 is absent, and the configuration selects the supplied lite stream.
- Local Chrome profiles measure a localhost development workload. Site-wide INP, tail latency across real sessions, production CDN range delivery and GPU utilization as a percentage remain unmeasured. Browser trace raster work is included as an indicator.

## J. Final source and test summary

- Node: 53/53 on Phase 05.7 and 56/56 on Phase 06.0. PHP: all runtime and test PHP files linted and the portfolio discovery test passed on both revisions.
- The new PHP-served suite passed 21 viewport layouts and the desktop, phone and tablet stage/20-cycle flows in its complete run. Final targeted checks passed for a slider click during autoplay, the muted native video and canvas pause/resume, the scroll cue states, dialog focus and the absence of active vendor and favicon requests.
- Bundled firefox passed the targeted desktop stage, gallery navigation, modal, focus and overflow check. Video was presenting during the checkpoint.
- Bundled webkit passed the targeted desktop stage, gallery navigation, modal, focus and overflow check. Video was still loading at the split checkpoint.

After the first ten warm-up dialog cycles in the desktop no-preference run, another 30 cycles held DOM counters at 1,365 nodes and 185 listeners. Post-GC JavaScript heap was 2,717,784 → 2,773,500 bytes and the last detached-DOM query reported 1 records.

The 24-photo fixture completed 20 animated desktop cycles and 3 phone cycles with collection, immersive view, zoom reset, focus confinement and cleanup. After desktop cycles 3/10/20, node and listener counts stayed at 1,389/185, and post-GC JS heap moved from 2,661,956 to 2,813,808 bytes. This bounded sample excludes long-session production memory.

### Existing browser suites

| Script | Baseline | Phase 06.0 |
| --- | --- | --- |
| `beyond-design-isolated.py` | Pass | Timed out |
| `beyond-slider-isolated.py` | Pass | Pass |
| `browser-smoke.py` | Exit 1 | Exit 1 |
| `chrome-compat.py` | Timed out | Timed out |
| `design-system-isolated.py` | Timed out | Timed out |
| `element-reveal-isolated.py` | Pass | Pass |
| `entrance-first-paint.py` | Pass | Pass |
| `entrance-flash.py` | Exit 1 | Timed out |
| `first-paint-stability.py` | Pass | Pass |
| `flip-tiles-integration.py` | Pass | Pass |
| `gallery-return-isolated.py` | Exit 1 | Pass |
| `glass-header.py` | Timed out | Timed out |
| `hero-rows-auto-theme-isolated.py` | Timed out | Timed out |
| `horizontal-hero-isolated.py` | Timed out | Exit 1 |
| `kinetic-text-isolated.py` | Exit 1 | Pass |
| `material-typography-isolated.py` | Pass | Pass |
| `native-video-isolated.py` | Unverified | Pass |
| `phase05.3-responsive-tabs-header.py` | Unverified | Timed out |
| `portfolio-isolated.py` | Unverified | Pass |
| `responsive-motion.py` | Unverified | Unverified |
| `scroll-reset.py` | Unverified | Unverified |
| `scroll-split-card.py` | Unverified | Unverified |
| `short-viewport-isolated.py` | Unverified | Unverified |
| `stage-scroll-isolated.py` | Unverified | Pass |
| `stage-scroll.py` | Unverified | Unverified |
| `typography-icons.py` | Unverified | Unverified |
| `video-hero.py` | Unverified | Unverified |
| `why-partner-assembly-isolated.py` | Unverified | Pass |
| `why-partner-copy-isolated.py` | Unverified | Unverified |
| `why-partner-isolated.py` | Unverified | Unverified |
| `why-partner-refinement-isolated.py` | Unverified | Unverified |

The legacy run encountered repeat Chrome readiness and network-idle stalls in this Windows session. The broad historical run was stopped after repeated resource timeouts and current paths were exercised through focused tests. The stage input, gallery return, native video, slider, Kinetic, KPI and portfolio fixtures passed in the focused run. The table uses each latest completed test result. Scripts with a nonzero exit, timeout or unverified status remain outstanding. First-paint fixture updates preserved every assertion and taught the fixtures to keep or omit the inline boot script as requested by each case.

### Snapshot diff

16 modified source or test files, 2 added test files, plus this report. Code and test diff excluding the report has 730 additions and 165 deletions by line. The source snapshot audit covers the complete media, image, font and vendor directories. All modifications remain local.

- Modified: `assets/css/kinetic-text.css`, `assets/css/main.css`, `assets/js/beyond-slider.js`, `assets/js/hero-controller.js`, `assets/js/hero-live-panels.js`, `assets/js/hero-media.js`, `assets/js/kinetic-text.js`, `assets/js/main.js`, `assets/js/portfolio.js`, `components/hero.php`, `index.php`, `tests/entrance-first-paint.py`, `tests/first-paint-stability.py`, `tests/gallery-return-isolated.py`, `tests/hero-native-video.test.mjs`, `tests/portfolio-isolated.py`.
- Added: `tests/phase06-browser.py`, `tests/phase06-performance.py`, this report.
- Removed: none.
- Git status was unavailable because the directory has no Git metadata. The file list is relative to the saved Phase 05.7 copy.


