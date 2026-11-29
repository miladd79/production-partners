# Live Video Cards Refinement — Phase 01.9.1

## Confirmed causes of poster / video inconsistency

| Cause | Detail |
| --- | --- |
| Divergent grayscale | CSS poster used `grayscale(0.93)`; WebGL shader used config `1.0` |
| Divergent cover Y | VideoTexture `offset.y` used `(1 - repeatY) * (1 - focalY)` while Canvas/CSS use `sy = (h - sh) * focalY` → framing shift |
| Milky overlay | Single composite gradient (`#080b0d55…` + soft grey radial) flattened blacks and read as haze |
| Freeze handoff | `suspendForHandoff()` at `p ≥ 0.003` paused the decoder and fed static captures into card fronts |

Colour-space path (VideoTexture `SRGBColorSpace` + `colorspace_fragment`) is retained as the correct Rec.709 display-referred pipeline — no double-gamma “brightness fix” was added.

## Before / after rendering pipeline

### Before
```
Poster CSS (gray 0.93, object-fit cover)
  → WebGL VideoTexture (gray 1.0, shifted Y cover)
  → freeze + dataURL stills on 4 card fronts
  → rotate to project backs
```

### After
```
Poster CSS (gray = HERO_GRAYSCALE 0.93, shared cover math)
  → WebGL VideoTexture (same grayscale + matched cover transform)
  → continuous live decoder
  → HeroLivePanels: 1 cover master → 4 UV canvases on card fronts
  → suspend only when no front face remains visible
  → rotate to project backs
```

## Colour-space corrections

- Unified grayscale token: `HERO_GRAYSCALE` / `--hero-grayscale` / `media.php video.grayscale = 0.93`.
- Shader, CSS poster, css-video fallback, and adapter photo filters share that value.
- VideoTexture remains `SRGBColorSpace` (no arbitrary brightness compensation).

## Shared media crop calculations

New module: `assets/js/hero-media-geometry.js`

- `coverSourceRect` — authoritative Canvas/CSS cover crop
- `coverTextureTransform` — Flip Tiles VideoTexture repeat/offset (flipY-aware, focalY aligned)
- `panelSourceRect` — four equal columns of the fullscreen composition
- `drawCoverFrame` — shared blit helper

Live panels and fallback capture both use this path. WebGL `applyVideoCover` Y offset corrected to match.

## Final cinematic overlay settings

Multilayer `.hero-shade` (outside rotating tiles):

| Layer | Token | Role |
| --- | --- | --- |
| Base | `--hero-base-shade: 0.16` | Neutral black deepen |
| Top | `--hero-top-shade: 0.50` | Header falloff |
| Center | `--hero-center-shade: 0.38` | Soft elliptical text scrim |
| Bottom | `--hero-bottom-shade: 0.45` | CTA / meta support |

Scroll behaviour: center/top/bottom track typography fade; overall strength clears into panel separation. No full-surface blur, no grey wash.

Adaptive contrast was **not** required after fixed overlay calibration.

## Live video panel architecture

`assets/js/hero-live-panels.js`

```
Single HTMLVideoElement
  → cover-cropped master canvas (stage size)
  → four card-front canvases (UV columns 0–3)
  → requestVideoFrameCallback loop while fronts visible
```

- One decoder / one timeline
- No per-card `object-fit: cover`
- Still `data-hero-panel-src` images retained as fallback only
- CSS 3D rotor / perspective / stagger unchanged

## Playback lifecycle

| State | Playback |
| --- | --- |
| Initial hero / Flip Tiles | Playing (unless user paused / reduced motion) |
| Colour reveal | Continues |
| Panel separation | Continues + live panel composer active |
| Card rotation (front visible, angle &lt; 90°) | Continues |
| All fronts hidden | Pause decoder; keep timestamp |
| Reverse to visible fronts / hero | Resume from preserved time |
| User pause | Authoritative across all surfaces |

## Reverse-scroll handling

- Reconstructs cards via existing scroll maps
- Restarts live panel painter when fronts reappear
- Restores Flip Tiles interaction below split without replaying typography entrance
- Honours `userPaused`

## Mobile performance

- Still one lite mobile source by default
- One decoded stream; four lightweight canvas blits (no 4× decode)
- Touch devices may skip Flip Tiles but still use live panels when motion is enabled
- Composer stops when fronts are gone

## Browser test results

Against `http://127.0.0.1:8765`:

| Suite | Result |
| --- | --- |
| `tests/video-hero.py` (live panels advance during split/rotate; reverse) | PASS |
| `tests/hero-backdrop.test.mjs` | PASS |
| `tests/hero-media-geometry.test.mjs` | PASS |
| `tests/hero-media.test.mjs` | PASS |

Honest limitation: full 42s perceptual WCAG sampling of every scene was not automated; overlay tokens are calibrated for editorial contrast and remain CSS-tunable. No before/after screenshot binaries are stored in-repo (user-supplied references were reviewed in-session via the audit).

## Remaining limitations

- Live panels use Canvas 2D blits (not a second WebGL context) — efficient enough for the shared frame, but not zero-copy GPU texture sharing into CSS 3D.
- Poster WebP vs decoded frame 0 can still differ by encoder still-frame grading inside the asset itself; runtime paths are now aligned.
- Image mode is unchanged and does not use live panels.

## Modified files

- `assets/js/hero-media-geometry.js` *(new)*
- `assets/js/hero-live-panels.js` *(new)*
- `assets/js/hero-media.js`
- `assets/js/hero-controller.js`
- `assets/js/hero-flip-tiles-adapter.js`
- `assets/js/debug-overlay.js`
- `assets/css/main.css`
- `assets/vendor/flip-tiles/src/digital-renderer.js`
- `components/hero.php`
- `config/media.php`
- `tests/hero-backdrop.test.mjs`
- `tests/hero-media-geometry.test.mjs` *(new)*
- `tests/video-hero.py`
- `LIVE-VIDEO-CARDS-REFINEMENT-REPORT.md`
- `production-partners-phase01.9.1-live-video-cards.patch`

Approved V2 video masters and posters were not modified.
