# Phase 06.1 — Development Performance Inspector

## Scope

The inspector is an observation-only development tool. PHP emits its opt-in marker only with `debug=1&perf=1` on loopback or through an explicit PHP development-server allowlist. `assets/js/main.js` dynamically loads the inspector on that marker. The ordinary page and the existing `?debug=1` overlay request neither monitor module. The project keeps its existing media and rendering quality, including the single live compositor master capped at 1920 pixels on its longest edge.

## What is measured

- `assets/js/performance-monitor.js` classifies fullscreen playback, split, four-card idle, rotation, gallery morph and idle, reverse, layering, KPI, portfolio opening/closing and ordinary scrolling. A stage change closes the previous window and drops the cross-stage interval. Idle calibration is capped at one second and each active window at 2.2 seconds. Input and observed state changes wake one RAF scheduler. After a window expires, idle sampling does not repeat without a stage change or explicit reset/resume. Visibility suspension cancels pending callbacks and closes the sample window.
- The estimated reference interval is the lower 20th percentile of up to 280 observed intervals, with at least eight needed to estimate. Each stage keeps up to 280 recent intervals, plus 36 recent windows overall and up to 60 long tasks where supported. The inspector shows the median, P95, five worst intervals, effective callback rate and the proportion of intervals above 1.5× the estimated reference. RAF is an estimate of callback cadence and measures neither presented UI FPS nor CPU/GPU utilization. The long-task observer is attached only while sampling.
- `assets/js/performance-inspector.js` reports native video totals and dropped frames independently from RAF. Total minus dropped frames is presented as an estimate. It also reports actual master/panel dimensions, draw and allocation counters, hero stage and progress, transition target, responsive mode, modal state, visibility and Reduced Motion. Core samples read cached geometry or state and do no layout reads or DOM writes. The UI updates at 2 Hz while visible, expanded and running. `assets/css/debug.css` gives the Performance Inspector an opaque surface and contains its layout and paint.
- Pause, Resume, Reset and Export JSON belong to the development inspector. Export creates a local download. It contains relative timing and counters, with no URL, storage, identifier or third-party transmission. The native dialog retains top-layer priority, and its opening and closing samples can be reviewed after closing it.

## Open and export

### Desktop on Windows

From the project root, start the existing local PHP development server and open [the Performance Inspector](http://127.0.0.1:8000/?debug=1&perf=1).

```powershell
php -S 127.0.0.1:8000 -t .
```

Drive the flow you want to inspect. Use **Pause** to freeze the measurements, **Reset** for a fresh session, and **Export JSON** to download `production-partners-performance.json`.

### Physical mobile in an authorized development environment

Use a trusted development LAN and replace the example addresses with the development computer's LAN IPv4 address and the test phone's IPv4 address. Bind only to that development interface. The PHP built-in server permits inspector activation only for the configured site host and client pair. Keep access limited to the authorized development network.

```powershell
$env:PP_PERF_DEV_HOST = '192.168.1.10'
$env:PP_PERF_DEV_CLIENT = '192.168.1.24'
php -S "${env:PP_PERF_DEV_HOST}:8000" -t .
```

Open `http://192.168.1.10:8000/?debug=1&perf=1` on the allowlisted phone, changing the host to match the configured address. Run the interaction and use **Export JSON**. Use the browser's Downloads view to retrieve the file. Stop the server with Ctrl+C and remove the two environment variables when the session ends. This setup is for local experiments. PHP's built-in server is separate from the range-capable timing harness.

## Verification

`tests/performance-monitor.test.mjs` tests classification, stage isolation, 60 Hz and 120 Hz input, late-frame math, bounded retention, long-task attachment, hidden/pause/reset/destroy, and serializable data. `tests/phase06-monitor-browser.py` exercises the real PHP entrypoint with shipped video, local resource requests, debug gates, visibility, portfolio transitions, navigation, resize, Reduced Motion and an actual downloaded JSON file.

All 61 Node tests passed. PHP lint and portfolio image discovery passed. The final PHP browser test also passed the KPI stage, hidden-tab suspension, the external-Host rejection on loopback, pause/resume and reset. The explicit development-host allowlist was exercised on the PHP development server with allowed and rejected Host values on a loopback-only connection. Physical mobile hardware and high refresh displays remain untested.

### Enabled versus disabled

Three alternating pairs sampled the same wheel sequence, shipped media and 1440 × 900 Chrome viewport. The development inspector stayed expanded in the enabled runs. Chrome's independent RAF sampler measured both arms. The observations below are in milliseconds. Renderer task totals come from CDP and do not measure device CPU utilization.

| Transition | Median run P95, disabled → enabled | Worst RAF interval, disabled → enabled | Median renderer task time, disabled → enabled |
| --- | ---: | ---: | ---: |
| Split | 17.0 → 17.0 | 133.3 → 17.3 | 418.9 → 408.5 |
| Rotation | 17.1 → 17.1 | 83.3 → 32.8 | 59.3 → 52.8 |
| Gallery morph | 16.9 → 16.9 | 50.1 → 33.5 | 363.3 → 365.6 |
| Layered transition | 17.0 → 17.1 | 200.0 → 250.0 | 198.6 → 245.6 |

An earlier 4 Hz prototype showed a worse layered P95 in its paired batch. The final 2 Hz version with a contained opaque panel kept median RAF P95 within 0.1 ms across the sampled transitions. The layered renderer total and tail still increased in the final enabled batch. That result and the variability in the disabled runs limit conclusions about the cause of individual slow frames.

The three enabled trials each accumulated 18.1–23.8 ms in the sampler across 376–394 callbacks and 8.9–11.9 ms in 15 inspector refreshes. These direct measurements exclude later paint and layout work. Core work averaged approximately 0.06 ms per callback and the UI work averaged 0.75 ms per refresh in the median trial. Every enabled trial estimated a 16.6 ms reference interval.

### Visual comparison

Six paired screenshots at 1440 × 900 and 390 × 844 were pixel-identical with the monitor disabled and enabled. The captures compared fullscreen, split and gallery at matching positions with the inspector itself hidden only for the screenshots. Poster frames held the visual comparison constant. Live decode, Canvas activity and user input were verified separately.

[QA evidence, traces and exported JSON](<C:/Users/root/AppData/Local/Temp/pp-phase061-af79e750/PHASE06.1-QA-EVIDENCE.zip>)
