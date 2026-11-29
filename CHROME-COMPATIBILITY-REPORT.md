# Chrome Compatibility Report — Phase 01.1

## Confirmed root cause

Chrome was not failing to parse or execute the animation engine under normal desktop viewports. Automated Chromium, installed Google Chrome, Firefox, and WebKit all initialize `HeroController`, apply `.is-motion`, and advance scroll progress when:

- `prefers-reduced-motion` is **not** reduce
- `window.innerHeight >= 620`
- `window.innerWidth >= 320`
- JavaScript modules load successfully

The static “sequential page” layout is the intentional no-motion fallback in `assets/js/hero-controller.js`. In practice, Chrome sessions that look “broken” almost always hit that gate because:

1. **Docked Chrome DevTools** shrinks `innerHeight` below 620px (very common while inspecting the reported CSP issue).
2. **Browser zoom** or a short window reduces CSS viewport height below the same threshold.
3. **OS / Chrome reduced-motion** (`prefers-reduced-motion: reduce`) disables motion while Firefox may still appear animated if that preference is not active there.
4. Less commonly: a Chrome extension that blocks scripts (then `body.js` never appears). That was **not** reproduced on a clean Chrome profile.

Evidence from this environment:

| Viewport | Motion expected | Observed in Chrome |
|---|---|---|
| 1920×1080 | yes | `.is-motion`, progress updates |
| 1440×900 | yes | `.is-motion`, driver `gsap` or `native` |
| 1280×600 | no (`h < 620`) | static fallback |
| 1440×560 (DevTools-like) | no | static fallback + explicit reason string |

With PHP served at `http://127.0.0.1:8000/`, Chrome produced `body.js`, `hero-experience is-motion`, scroll `data-progress` from `0.000` → `1.000`, five `.is-ready` cards, and working flip-tiles hover.

## Why Firefox could work while Chrome looked static

Same codebase, different chrome around the page:

- Investigating only in Chrome DevTools docks the inspector and drops height under 620px → static fallback.
- Firefox DevTools often undocked / different docking → height stays eligible for motion.
- Windows “Animation effects” / Chrome reduced-motion emulation can differ per browser.

This matches the observed “Firefox fine, Chrome static” report without requiring a Chrome-only JS syntax failure.

## CSP investigation results

| Check | Result |
|---|---|
| CSP `<meta>` in `index.php` | None |
| CSP HTTP headers from PHP built-in server | None on `/`, JS, CSS |
| Project source `eval` / `new Function` / string timers | None in app JS |
| `assets/vendor/gsap.min.js` / `ScrollTrigger.min.js` | No `eval(` / `new Function` / `Function(` literals |
| App-induced CSP violations in Playwright Chrome | None observed |
| `unsafe-eval` added as workaround | **Not added** |

Conclusion: the DevTools CSP “Blocked / script-src / avoid eval” issue is **not the root cause** of the static hero. It is consistent with an extension, DevTools/issues noise, or another browsing context—not with this application’s scripts. Native scroll motion does not depend on GSAP eval.

## JavaScript initialization lifecycle

1. Optional classic deferred: `gsap.min.js` → `ScrollTrigger.min.js`
2. ES module: `main.js` → `header.js`, `hero-controller.js`, `flip-tiles.js`, `math.js`
3. `document.body.classList.add('js')`
4. `new HeroController` → `refresh()` → motion decision → `.is-motion` + geometry + optional ScrollTrigger notify driver
5. Double `requestAnimationFrame` refresh (hardening) for late Chrome layout
6. Scroll/rAF `render()` drives stages; Flip Tiles is independent Canvas

MIME types from PHP server: `application/javascript` for modules and vendor files. No module/CORS/MIME failures observed.

## Modifications

| File | Change |
|---|---|
| `index.php` | Local-only `?debug=1` enables debug boot script + CSS; sets `data-debug="1"` |
| `assets/js/hero-controller.js` | Explicit motion decision + `fallbackReason`; `matchMedia` min size; `visualViewport` listeners; double-rAF refresh; stage height guard; `scrollTo` `behavior:'auto'`; `getDiagnostics()` / `window.__PP_HERO__`; `data-fallback` |
| `assets/js/main.js` | Isolate optional GSAP entrance in `try/catch`; lazy-load debug overlay when `data-debug="1"` |
| `assets/js/debug-boot.js` | **New** early error / rejection / CSP violation capture |
| `assets/js/debug-overlay.js` | **New** on-page diagnostics + copy report |
| `assets/css/debug.css` | **New** overlay styles (pointer-safe, non-blocking layout) |
| `tests/chrome-compat.py` | **New** multi-browser / viewport / reduced-motion / no-GSAP suite |
| `tests/browser-smoke.py` | Skip PHP CLI render when `BASE_URL` set; Chrome channel fallback; ignore debug tags in inline mode |
| `.gitignore` | Ignore test artifacts / result JSON |
| `CHROME-COMPATIBILITY-REPORT.md` | This report |
| `production-partners-phase01.1-hotfix.patch` | Git-compatible hotfix diff |

## Before / after behaviour

**Before**

- Motion off had no on-page explanation.
- Short Chrome viewports (DevTools, zoom) silently looked like a “Chrome bug”.
- Optional GSAP entrance errors were uncaught.
- `scrollTo({ behavior: 'instant' })` used a newer enum alias.

**After**

- Same motion thresholds preserved (accessibility + short-viewport safety).
- Chrome/Firefox/WebKit animate when eligible.
- Fallback reason is exposed on `data-fallback`, diagnostics API, and `?debug=1` overlay.
- Native path still works when GSAP/ScrollTrigger are blocked or absent.
- No CSP weakening.

## Browser testing results

Executed against PHP built-in server `http://127.0.0.1:8000/`:

| Engine | Result |
|---|---|
| Playwright Chromium | 8/8 viewports pass; debug overlay yes; no-GSAP motion yes |
| Google Chrome channel | 8/8 viewports pass; debug overlay yes; no-GSAP motion yes |
| Firefox | 8/8 viewports pass |
| WebKit | 8/8 viewports pass |
| Chromium + reduced motion | Motion correctly disabled on all sizes |
| Existing `tests/browser-smoke.py` with `BASE_URL` | Passed (desktop tiles, mobile nav, scroll stages, dialog, reduced, short, no-JS) |
| `npm run check` | Passed |
| `php -l` on entry PHP | Passed |

Screenshot progress captures for Chrome 1440×900 were generated during `tests/chrome-compat.py` (0–100% steps). Artifact directories are gitignored.

Cursor’s embedded browser could not reach loopback (`chrome-error://`); verification used Playwright + system Chrome instead.

## Remaining limitations

- Motion remains disabled below 620×320 or when reduced-motion is active by design.
- Docked DevTools can still force the static fallback; use the debug overlay to confirm.
- CSP warnings from browser extensions are outside app control; the app does not set CSP.
- Physical Safari / iOS devices were not available here; WebKit was used as the closest automated stand-in.
- GSAP remains optional; pinning continues to use CSS `position: sticky`.

## Diagnostic overlay instructions

Only on local loopback hosts (`localhost`, `127.0.0.1`, `::1`, `*.localhost`):

```text
http://localhost:8000/?debug=1
```

or

```text
http://127.0.0.1:8000/?debug=1
```

The overlay shows viewport, reduced-motion, hero/motion status, exact fallback reason, GSAP/ScrollTrigger, canvas/3D/sticky support, scroll progress/stage, runtime errors, promise rejections, and observable CSP violations. Use **Copy report** to export JSON. It is off by default and is not emitted for non-local hosts even if `?debug=1` is present.
