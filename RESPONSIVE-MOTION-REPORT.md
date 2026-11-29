# Responsive Motion Report — Phase 01.2

## Confirmed root cause

Phase 01.1 correctly identified that Chrome (and Firefox at higher zoom) fell into the **static** layout when the CSS layout viewport height dropped below **620px**. Browser zoom reduces CSS pixels, so a laptop window that works at 80–90% zoom can cross that gate at 100%.

That was an architectural height cliff, not a CSP or animation-engine failure. Phase 01.1 diagnostics and CSP findings remain valid and are preserved.

## Existing restrictions (before 01.2)

| Location | Restriction |
|---|---|
| `hero-controller.js` | `motion` only when `innerHeight >= 620` and `width >= 320` |
| `main.css` `.hero-content h1` | `clamp(42px, 7.15vw, 112px)` — width-led, weak height awareness |
| `main.css` `@media (max-height:600px) landscape` | Forced `min-height:620px` on `.hero-intro` (taller than short viewports) |
| Sticky stage | `--hero-height: 100svh` not always equal to JS geometry viewport |
| Portfolio `geometry()` | `Math.max(90, …)` band could fight short stages |

## New responsive architecture

Shared source of truth:

- `document.documentElement.dataset.motionMode` / `#hero-experience[data-motion-mode]`
- Values: `full` | `compact` | `static`
- `.is-motion` remains on for **full** and **compact**
- Layout decisions use **`document.documentElement.clientWidth/clientHeight`** (CSS layout viewport under page zoom). `visualViewport` is observed for chrome changes and diagnostics only — not treated as desktop page zoom.

| Mode | Layout height | Behaviour |
|---|---|---|
| **full** | ≥ 720px | Full cinematic composition, scroll factor 1.75 (desktop) / 1.05 (mobile) |
| **compact** | 480–719px | Same animation sequence with tighter type, header, spacing, panel scale, scroll factor 1.35 / 0.95 |
| **static** | &lt; 480px, width &lt; 320, reduced-motion, or JS unavailable | Accessible sequential layout |

JS sets `--hero-height` on the track to the measured layout height while motion is active so sticky stage and geometry share one measurement. `ResizeObserver` + rAF-debounced refresh preserve scroll progress when possible.

Typography uses height-aware CSS variables (`min(vw, svh)` / rem clamps). Compact mode overrides spacing tokens via `html[data-motion-mode=compact]`. The landscape `min-height:620px` force was removed; short landscape uses fluid tokens instead.

## Final breakpoint / content-fit logic

1. Reduced motion → `static`
2. Width &lt; 320 → `static`
3. Height &lt; 480 → `static`
4. Height ≥ 720 → `full`
5. Else → `compact`
6. `geometry()` measures header + portfolio heading, compresses the portfolio band if needed, and clamps every final card rect inside the stage (no negative sizes, no off-stage fifth card)

Thresholds were validated against the Phase 01.2 viewport matrix (including 1366×600, 1280×480, 1024×600).

## Modified files

| File | Change |
|---|---|
| `assets/js/hero-controller.js` | Three-mode decision, layout viewport, RO refresh, unified stage height, compact geometry |
| `assets/css/main.css` | Height-aware type/spacing tokens, compact mode rules, remove 620px landscape force |
| `assets/js/flip-tiles.js` | Slightly smaller tiles/radius in compact |
| `assets/js/debug-overlay.js` | Mode, stage, content, portfolio band, warnings, headline size |
| `tests/responsive-motion.py` | New multi-browser matrix |
| `tests/chrome-compat.py` | Motion expectation updated to ≥480 |
| `.gitignore` | Ignore new results JSON |
| `RESPONSIVE-MOTION-REPORT.md` | This report |
| `production-partners-phase01.2-responsive-motion.patch` | Hotfix patch |

## Before / after

| Situation | Before (01.1) | After (01.2) |
|---|---|---|
| 1366×768 @ ~100% CSS px | full motion if h≥620 | **full** |
| 1366×600 (zoom / short laptop) | **static** | **compact** motion |
| 1280×480 | **static** | **compact** motion |
| 1280×450 | static | static (intentional) |
| Reduced motion | static | static |
| Headline at short height | Width-only clamp / abrupt | Fluid `min(vw, svh)` + compact tokens |

## Browser / viewport testing

PHP server: `http://127.0.0.1:8000/`

`tests/responsive-motion.py` — **executed**:

| Engine | Viewports | Result |
|---|---|---|
| Chromium | 12/12 | pass |
| Chrome | 12/12 | pass |
| Firefox | 12/12 | pass |
| WebKit | 12/12 | pass |
| Chromium reduced-motion | 12/12 static | pass |
| No-GSAP @ 1366×600 | compact + 5 ready cards | pass |
| Debug overlay @ 1280×550 | shows `Motion mode: compact` | pass |

Also re-ran `tests/browser-smoke.py` (BASE_URL) and `npm run check` — pass.

Screenshot samples written under `tests/artifacts/` for selected sizes (gitignored): progress 0% / 35% / 100% at 1440×900, 1366×600, 1280×480.

## Zoom testing note

**Actual Chrome/Firefox UI zoom (Ctrl+/−) was not driven by automation** in this environment.

What was tested instead:

1. **CSS viewport matrix** matching real laptop heights under zoom.
2. **Zoom-equivalent CSS viewports** derived from a 1440×900 baseline:

| Approx zoom | CSS viewport | Mode |
|---|---|---|
| 80% | 1800×1125 | full |
| 90% | 1600×1000 | full |
| 100% | 1440×900 | full |
| 110% | 1309×818 | full |
| 125% | 1152×720 | full |
| 150% | 960×600 | compact |
| 200% | 720×450 | static |

These emulate page-zoom CSS-pixel shrinkage; they are not identical to DevTools deviceScaleFactor or mobile pinch-zoom.

## Remaining limitations

- Below 480px height, cinematic motion remains disabled by design.
- Extreme text zoom / OS scaling beyond tested CSS sizes may still compress the intro; debug overlay surfaces overflow warnings.
- Gallery “release to document flow” was evaluated; final cards are clamped into the stage instead, which kept the editorial grid intact across the tested compact range.
- Physical device Safari not available; WebKit automation used.

## Diagnostic overlay

```text
http://localhost:8000/?debug=1
```

Loopback only. Shows layout/visual viewports, stage and content sizes, active mode, fallback reason, headline size, portfolio band, scroll distance/progress, and warnings. Use **Copy report** for JSON.
