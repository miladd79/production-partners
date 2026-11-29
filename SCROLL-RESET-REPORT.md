# Scroll Reset Report — Phase 01.6

## Problem

Fresh loads and reloads could restore a previous scroll offset or honour a URL fragment (`#selected-work`, `#home`, …), so users briefly (or permanently) landed mid-animation or on the portfolio instead of the fullscreen monochrome hero.

A contributing behaviour in `HeroController` also called `goToWork(false)` whenever `location.hash === '#selected-work'` on construction.

## Implementation

### Early boot (`assets/js/boot-scroll.js`)

Loaded **synchronously in `<head>`** (no `defer` / `async`) before body parse and before deferred GSAP / module `main.js`:

1. `history.scrollRestoration = 'manual'` when supported.
2. If `location.hash` is present → `history.replaceState(history.state, '', pathname + search)` (preserves query / UTM / `debug`, no reload, no extra history entry).
3. Instant `scrollTo(0, 0)` (not smooth).
4. One more pin on `DOMContentLoaded` unless the user already scrolled.
5. `pageshow` with `persisted` (bfcache) **does not** force the hero — leaves the restored page alone.
6. Stops auto-pinning after user wheel/touch/key scroll or after module boot calls `complete()`.

No `eval`, no inline script required (CSP-friendly external file). Global CSS already uses `scroll-behavior: auto`.

### Module coordination

- Removed constructor auto-jump to `#selected-work`.
- Added `HeroController.resetInitialView()` — scroll 0, progress 0, header theme `hero`, Flip Tiles progress 0, ScrollTrigger refresh, `render()`.
- `main.js` calls `resetInitialView` after controller init; does **not** strip hashes again.
- `popstate` still runs `goToWork(false)` when the in-session hash is `#selected-work` (normal back/forward).

### Preserved

- In-session Our Work / Explore Our Work / `pushState('#selected-work')`.
- Query strings including `?debug=1` and UTM params.
- Prior Phase 01.1–01.5 behaviour.

## Modified files

| File | Role |
| --- | --- |
| `assets/js/boot-scroll.js` | New early boot |
| `index.php` | Sync script tag in `<head>` |
| `assets/js/hero-controller.js` | `resetInitialView`; remove load-time hash jump |
| `assets/js/main.js` | Reset coordination + `popstate` |
| `tests/scroll-reset.py` | Regression suite |
| `SCROLL-RESET-REPORT.md` | This document |
| `production-partners-phase01.6-scroll-reset.patch` | Patch |

## Browser test results

Command: `BASE_URL=http://127.0.0.1:8000/ python tests/scroll-reset.py`

| Browser | Result |
| --- | --- |
| Chromium (Chrome channel) | PASS |
| Firefox | PASS |
| WebKit | PASS |

Covered scenarios (full document loads via `about:blank` → URL so boot actually re-runs):

1. Open without hash → scroll 0, progress 0, theme hero  
2. Open `#selected-work` → hash removed, hero start  
3. Go to work → reload → hero start, hash cleared  
4. Mid-animation reload → hero start  
5. Bottom reload → hero start  
6–7. Flip Tiles reveal → reload → coverage ≈ 0  
8. `?debug=1#selected-work` → search kept, hash cleared  
9. UTM + hash → query kept, hash cleared  
10. After init, click Our Work → hash + scroll still work  
11. Reduced-motion + hash load → hero start  
12. Mobile + hash load → hero start  

Artifacts: `tests/artifacts/scroll-reset/`.

Not claimed: exhaustive Safari macOS device lab; visual recording of every reload flash (assertions cover hash/scroll/progress/theme).

## Notes

- Same-document hash changes (address bar edit while already on the page) are intentional user navigation and are **not** stripped — only fresh loads/reloads run boot cleanup.
- BFCache restores are left intact by design.
