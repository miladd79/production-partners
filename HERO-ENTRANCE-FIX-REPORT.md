# Hero Entrance Flash Fix — Phase 01.8

## Confirmed root cause

The Flash of Unanimated Content was caused by **late GSAP preparation**, not by Flip Tiles or font loading.

Previous sequence:

1. CSS painted hero copy at its **final visible** pose.
2. Deferred GSAP + module `main.js` loaded (~hundreds of ms later).
3. `HeroController` (and Flip Tiles adapter import) ran first.
4. `playHeroEntrance()` called `gsap.set(... autoAlpha: 0 / yPercent: 105)`.
5. Visible copy **snapped hidden**, then the entrance played — a clear flash/jump.

`document.body.classList.add('js')` also occurred only after the module ran, so there was no early CSS hook for a prepared entrance pose.

## Previous vs updated initialization

| Stage | Before | After |
| --- | --- | --- |
| Sync `<head>` boot | Hash + scroll only | + `html.js`, `data-entrance-state=pending\|complete` |
| First paint of copy | Final visible | Pending entrance offsets (CSS) |
| Module start | Controller → entrance | Entrance armed first |
| Flip Tiles / geometry | Same tick as entrance | Dynamic `import('./hero-controller.js')` after entrance |
| fonts.ready | scheduleRefresh | scheduleRefresh only — **never** replays entrance |
| Fail-safe | None | 2.8s timeout releases pending → complete |

## First-paint CSS strategy

When `html.js[data-entrance-state="pending"]`:

- Eyebrow / description / actions / meta: `opacity: 0` + small `translateY`
- Line inners: `translate3d(0, 105%, 0)` inside existing overflow-hidden masks

Untouched: hero background, Flip Tiles host, floating glass header, brand, nav.

No-JS: boot script never runs → no pending attribute → full readability.

`prefers-reduced-motion`: boot sets `complete` immediately; CSS media query also forces visible pose if pending somehow remains.

## Entrance lifecycle

States: `pending` → `running` → `complete` (or immediate `complete` for reduced motion / failure).

`playHeroEntrance`:

1. Single-play guard (`played`).
2. `gsap.set` matching the CSS pending pose (no visual snap).
3. Flip attribute to `running` (inline styles hold the pose).
4. Timeline (same Phase 01.7 timing).
5. `clearProps` + `complete`.

`releaseHeroEntrance()` clears styles if GSAP is missing, scrolled, or timed out.

## Dependency initialization changes

- Entrance no longer waits on Flip Tiles / Three.js / portfolio images / `window.load`.
- `HeroController` loads via dynamic import after entrance starts.
- Scroll-driven `#hero-content` fades remain on the outer wrapper; entrance uses nested line/eyebrow targets.

## Modified files

| File | Change |
| --- | --- |
| `assets/js/boot-scroll.js` | Entrance pending marker + fail-safe |
| `assets/js/hero-entrance.js` | Lifecycle, release helper, no snap-from-visible |
| `assets/js/main.js` | Entrance before dynamic controller import |
| `assets/css/main.css` | Pending first-paint rules |
| `tests/entrance-flash.py` | FOUC / no-JS / reduced / once-only checks |
| `HERO-ENTRANCE-FIX-REPORT.md` | This report |
| `production-partners-phase01.8-entrance-flash-fix.patch` | Patch |

## Browser and loading test results

`BASE_URL=http://127.0.0.1:8000/ python tests/entrance-flash.py`

| Browser | Result |
| --- | --- |
| Chromium | PASS |
| Firefox | PASS |
| WebKit | PASS |

Also: `tests/browser-smoke.py` PASS (Flip Tiles coverage, motion modes, portfolio).

Captured artifacts in `tests/artifacts/entrance-flash/`:

- `*-01-before-main.png` — header + background visible; title lines still translated (not final composition)
- `*-02-during-or-after-entrance.png` / `*-03-complete.png`
- `*-04-no-js.png` — full copy visible
- `*-05-reduced.png` — complete, visible

Assertions covered: pending/running never shows identity-transform final lines; complete once; resize/scroll-to-top does not reset; hash reload still clears hash and ends complete.

## Remaining limitations

- Very fast devices may reach `running` before an automated “pre-main” sample; the important invariant is no final-state text while `pending`.
- Fail-safe at 2.8s is a safety net, not a design delay.
- Pixel-perfect video of every GPU frame was not archived beyond Playwright screenshots + probes.
