# Interactive Cinematic Video Hero — Phase 01.9

## Existing architecture audit

The pre-01.9 hero was an **image + Flip Tiles** pipeline:

1. PHP `config/media.php` supplied a colour photograph URL (+ optional mono).
2. `components/hero.php` painted an `<img class="hero-photo">` under `#flip-tiles-host`.
3. `HeroFlipTilesAdapter` generated a grayscale blob when needed and mounted vendor Flip Tiles with dual image URLs.
4. Vendor `loadMedia` → `createMediaSurface` (cover-crop canvas) → `THREE.CanvasTexture` for front (mono) and reverse (colour).
5. `HeroController` drove scroll progress into tile handoff (`p < 0.115`) then the existing four-panel split / rotate / morph.

**Blockers for drop-in video:** image-only `loadImage`, one-shot canvas bake, no `VideoTexture` path, no runtime grayscale uniform, package options contract rejected unknown media fields.

**Preserved:** CSS typography entrance (01.8.1/01.8.3), transparent Flip Tiles backdrop (01.8.2), glass header, scroll reset (01.6), motion modes, portfolio project photographs.

## Video source selection strategy

Central config in `config/media.php` → JSON `#hero-media-config` → `assets/js/hero-media.js`.

| Layout | Default source |
| --- | --- |
| Width > 800 | `hero-desktop-v2.mp4` + desktop poster |
| Width ≤ 800 | `hero-mobile-v2-lite.mp4` (`mobile_quality: lite`) + mobile poster |
| Optional | `mobile_quality: full` → `hero-mobile-v2.mp4` |

Only one `<video>` element is created. Source swaps only when the desktop/mobile breakpoint crosses — ordinary resize does not reload. DPR alone never selects the full mobile master.

## Flip Tiles runtime changes

Minimal vendor extensions (not a rewrite):

- `configuration.js` — preserve `HTMLVideoElement` media; add `media.grayscale` (0–1).
- `flip-tiles.options.js` — include `grayscale: 0` so package validation still passes.
- `flip-tiles.js` — `loadMedia` accepts a shared video element for both faces; keep render loop alive while video plays.
- `digital-renderer.js` — shared `THREE.VideoTexture`, cover crop via texture offset/repeat, fragment-shader grayscale on front faces, safe texture dispose for video.

## VideoTexture integration

```
HTMLVideoElement (one)
        ↓
THREE.VideoTexture (one, shared)
        ↓
foreground uniform  →  grayscale mix in fragment shader
background uniform  →  full colour (same texture)
        ↓
Original instanced Flip Tiles geometry / deposit / coverage
```

Coverage is independent of video time and loop boundaries.

## Grayscale shader implementation

Fragment shader adds `uniform float grayscale`. Front faces (`face > 0.5`) mix RGB toward Rec.709 luma. Reverse faces remain full colour. Image mode keeps pre-baked mono textures with `grayscale: 0`.

## Poster-to-video handoff

1. Approved V2 posters render immediately via `<picture>` (desktop/mobile).
2. CSS typography entrance runs independently.
3. Video loads asynchronously (`muted`, `playsinline`, `loop`).
4. Flip Tiles mounts only after a decodable frame (`readyState` + dimensions).
5. WebGL host stays opacity 0 until first painted frame (`frameCount` + `drawCalls`).
6. Poster remains opaque underneath — no black intermediate layer.

`requestVideoFrameCallback` is used when useful while playing; init does **not** block on rvfc for a paused element (that previously stalled boot).

## Video-to-panel frame capture

On scroll past `p ≈ 0.003`:

1. Stop new hover deposits (existing adapter handoff).
2. `HeroVideoController.suspendForHandoff()` pauses video and captures `drawImage(video)` to a data URL.
3. Captured frame replaces `#hero-photo` and `[data-hero-panel-src]` card fronts.
4. Existing split/rotate/morph continue unchanged; portfolio backs still use `config/media.php` project photos.

Capture failure falls back to the visible poster (never a black frame).

## Reverse-scroll behaviour

Returning to `p < 0.003`:

- Seek back to captured timestamp when available.
- Resume playback without restarting from zero.
- Preserve tile coverage (vendor grid state retained).
- Genuine reload restores time 0 + grayscale tiles via Phase 01.6 scroll reset.

## Responsive modes

| Mode | Behaviour |
| --- | --- |
| Desktop + fine pointer | Full interactive Flip Tiles + live video texture |
| Touch / no-hover video | Lightweight CSS-filtered video (`data-hero-render=css-video`) + scroll colour reveal + capture |
| Reduced motion | Poster only; video skipped |
| Save-Data | Video skipped |
| Image mode (`hero.mode = image`) | Previous photograph pipeline |

## Accessibility controls

Unobtrusive `#hero-video-toggle` (custom SVG pause/play) with accessible label, keyboard focus ring, and `aria-pressed`. Does not conflict with CTAs or meta layout.

## Performance notes

- One video decoder, one VideoTexture, one WebGL context.
- Render loop continues only while tiles are active **or** video is playing.
- Suspend decode after handoff / when off-stage.
- Adaptive tile budget and DPR cap retained from vendor.
- Mobile defaults to 720×1280 lite (~4.08 MB).

Measured in Chromium smoke (`BASE_URL`): Flip Tiles `videoTexture: true`, coverage advanced on pointer path (~0 → ~0.40), scroll stages intact, no horizontal overflow.

## Browser test results

Executed against `http://127.0.0.1:8765`:

| Suite | Result |
| --- | --- |
| `tests/video-hero.py` (desktop handoff/reverse, mobile lite, reduced motion, early scroll) | PASS |
| `tests/browser-smoke.py` (with BASE_URL) | PASS — Flip Tiles video texture confirmed |
| `tests/entrance-first-paint.py` | PASS |
| `tests/scroll-reset.py` | PASS after switching waits from `networkidle` → `domcontentloaded` (video keeps network busy) |
| `tests/hero-backdrop.test.mjs` | PASS |
| `tests/hero-media.test.mjs` | PASS |

Honest limitation: full multi-browser visual inspection of architectural texture fidelity was not exhaustively screenshot-diffed; functional probes confirmed continuity (no black flash, poster opacity, capture timestamp, reverse coverage).

## Known limitations

- Touch devices prefer CSS-video reveal rather than heavy WebGL tiles (by design).
- Autoplay rejection keeps the poster; site remains usable.
- Cover crop for VideoTexture uses texture offset/repeat; CSS object-fit on the poster/panels remains the geometric reference for handoff frames (full-frame capture + CSS cover).
- Package options must keep `media.grayscale` in the saved values blob or import throws.

## Configuration instructions

Edit `config/media.php`:

```php
'hero' => [
  'mode' => 'video', // or 'image'
  'url' => 'assets/media/hero/hero-desktop-v2-poster.webp',
  'video' => [
    'desktop' => 'assets/media/hero/hero-desktop-v2.mp4',
    'mobile_lite' => 'assets/media/hero/hero-mobile-v2-lite.mp4',
    'mobile' => 'assets/media/hero/hero-mobile-v2.mp4',
    'desktop_poster' => '...',
    'mobile_poster' => '...',
    'mobile_quality' => 'lite', // or 'full'
    'grayscale' => 1.0,
    // autoplay/loop/muted/playsinline …
  ],
],
```

Debug overlay (`?debug=1` on loopback) now reports media mode, source, quality, time, readyState, texture status, handoff, and capture timestamp.

## Modified files

- `config/media.php`
- `index.php`
- `components/hero.php`
- `components/icons.php` (pause/play)
- `assets/css/main.css`
- `assets/js/hero-media.js` *(new)*
- `assets/js/hero-controller.js`
- `assets/js/hero-flip-tiles-adapter.js`
- `assets/js/debug-overlay.js`
- `assets/vendor/flip-tiles/src/configuration.js`
- `assets/vendor/flip-tiles/src/flip-tiles.js`
- `assets/vendor/flip-tiles/src/digital-renderer.js`
- `assets/vendor/flip-tiles/flip-tiles.options.js`
- `tests/hero-media.test.mjs` *(new)*
- `tests/video-hero.py` *(new)*
- `tests/scroll-reset.py` (networkidle → domcontentloaded)
- `INTERACTIVE-VIDEO-HERO-REPORT.md`
- `production-partners-phase01.9-video-hero.patch`

Approved media binaries under `assets/media/hero/` are **not** modified or included in the patch.
