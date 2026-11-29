# Flip Tiles Integration Report — Phase 01.3

## Why the previous effect was incorrect

The Phase 01 Canvas 2D `assets/js/flip-tiles.js` renderer was a temporary colour spotlight:

- Tiles faded back to monochrome when the pointer left.
- Geometry was a 2D projection, not instanced 3D boxes.
- Thickness, perspective, mixed-axis rotation, wave propagation and shaders did not match the approved tweak it Flip Tiles package.

The required interaction is a **persistent cumulative reveal**: each tile rotates in real 3D, shows the colour photograph, and **stays revealed**.

## How the original runtime was integrated

1. Extracted `flip-tiles-vanilla-0.1.0-prototype.2-customized.zip`.
2. Copied `assets/01-flip-tiles-vanilla/` → `assets/vendor/flip-tiles/` (package kept intact, including Three.js MIT notices).
3. Added `assets/js/hero-flip-tiles-adapter.js` which calls:

```js
import { mountFlipTiles } from "../vendor/flip-tiles/src/flip-tiles.js";
import options from "../vendor/flip-tiles/flip-tiles.options.js";
```

4. Mount host: `#flip-tiles-host` inside the hero backdrop (replacing `#tile-canvas`).
5. `HeroController` drives scroll handoff via `tiles.onScrollProgress(p)`; the old Canvas class is removed.
6. Vendor CSS linked from `index.php`.

### Vendor modification (minimal)

`assets/vendor/flip-tiles/src/configuration.js` — `portableImage()` also accepts `blob:` URLs so locally generated monochrome textures can be passed through `normalize` / `update` safely.

## Configuration preserved vs overrides

Imported customized values from `flip-tiles.options.js` (reach 442, mixed direction, natural depth, pixel 64, speed 800, perspective 45, tileDepth 4, variation 0.7, responsiveSize, dprCap 2, etc.).

| Setting | Package | Integration | Reason |
|---|---|---|---|
| `entrance` | `true` | **`false`** | Avoid a second arrival fold competing with the hero title entrance |
| `touchMode` | `interact` | **`page`** | Keep vertical page scroll / pinch-zoom on touch |
| `media.foreground/background` | placeholders | Hero colour + mono (or generated grayscale) | Landing-page photography |
| Focal X/Y | 0.5 / 0.5 | From `config/media.php` percentages → 0–1 | Match existing crop |

## Image configuration

`config/media.php`:

```php
'hero' => [
  'url' => 'assets/images/hero.webp',          // colour (required)
  'monochrome_url' => null,                    // optional dedicated mono
  'focal' => [50, 50],
],
```

- If `monochrome_url` is set, it is used as the WebGL front face.
- If null, a same-dimension grayscale texture is generated offscreen from `url` (blob URL).
- Project / hero colour paths are unchanged; vendor demo placeholders are not used on the landing page.

## Persistent reveal behaviour

Uses vendor `DigitalRenderer.deposit()` which skips tiles with `progress >= 1` and stores monotonic progress. Pointer leave does **not** call `reset()` / `clear()`. Coverage is observed via `controller.getState().coverage`.

## Hover → scroll handoff

| Scroll progress | Behaviour |
|---|---|
| `< 0.003` | Interactive Flip Tiles; colour photo opacity 0 underneath |
| `0.003–0.115` | Pointer disabled; `revealAt` grid completes remaining tiles; crossfade host → colour photo |
| `≥ 0.115` | Host hidden; colour photo visible; panel animation owns the stage |

Fast scrolling does not wait for every tile animation — the underlying `#hero-photo` is the same colour asset/crop.

Reverse scroll to the top restores `handoff: interactive` **without** calling `reset()`, so prior coverage is preserved (vendor resize already preserves progress when the grid is rebuilt).

## Responsive compatibility

Phase 01.1 / 01.2 motion modes (`full` / `compact` / `static`) remain. Flip Tiles still initializes in compact (e.g. 1366×600). Reduced motion skips the WebGL mount and shows the static photograph.

## Performance

Single `mountFlipTiles` instance, one WebGL2 context, instanced mesh (vendor architecture). Suspended after scroll handoff (`pointer-events: none`, host hidden). `destroy()` available on adapter teardown.

## Browser testing (executed)

PHP server `http://127.0.0.1:8000/` — `tests/flip-tiles-integration.py` + `tests/browser-smoke.py`:

| Engine | Result |
|---|---|
| Chrome | pass — coverage rises, no leave reset, scroll stages OK |
| Chromium | pass |
| Firefox | pass |
| WebKit | pass |
| Reduced motion | Flip status `skipped` |
| Compact 1366×600 | Flip `running` + motion mode `compact` |

Example Chrome coverage marks: ~7.5% → 33% → 55% → 86% after sweeps (leave did not reduce coverage).

Screenshots under `tests/artifacts/` (gitignored): initial, mid coverage, scroll 12/35/50/end.

## Remaining limitations

- A full 100% coverage sweep depends on pointer path density; scroll handoff forces remaining tiles via `revealAt` grid + photo crossfade.
- SVG demo heroes work; production should use raster WebP/JPEG/PNG for best WebGL upload behaviour.
- Physical iOS Safari not tested; WebKit automation used.
- Storefront preview photographs are not in the ZIP; equivalence is vs the same controlled hero asset + customized options.

## Diagnostic overlay

`http://localhost:8000/?debug=1` now includes Flip Tiles version, engine, status, handoff, coverage %, grid, settled/flipping/queued, draw calls, WebGL lost flag, and fallback reason.

## Modified / added files

| Path | Role |
|---|---|
| `assets/vendor/flip-tiles/**` | Original package (+ blob: portableImage) |
| `assets/js/hero-flip-tiles-adapter.js` | Integration adapter |
| `assets/js/hero-controller.js` | Uses adapter; scroll handoff |
| `assets/js/debug-overlay.js` | Flip diagnostics |
| `assets/js/flip-tiles.js` | **Removed** (old Canvas approx) |
| `assets/css/main.css` | Layer / pointer stacking |
| `components/hero.php` | Flip host markup |
| `config/media.php` | `monochrome_url` |
| `index.php` | Vendor stylesheet |
| `tests/flip-tiles-integration.py` | Regression |
| `tests/browser-smoke.py` | Flip coverage asserts |
| `.gitignore` | Results / extract |
| `FLIP-TILES-INTEGRATION-REPORT.md` | This report |
| `production-partners-phase01.3-flip-tiles.patch` | Hotfix patch |

## Applying the patch

`production-partners-phase01.3-flip-tiles.patch` is a binary-capable Git patch that adds the vendor package and the Phase 01.3 application files.

On a tree that already contains Phase 01.2 versions of the same paths, prefer:

1. Copy `assets/vendor/flip-tiles/` from this project (or extract the ZIP to that location).
2. Copy/replace the modified application files listed above.
3. Delete obsolete `assets/js/flip-tiles.js` if it is still present.

If `git apply` reports existing-file conflicts, resolve by keeping the Phase 01.3 file contents from this working tree.

### Vendor install note (if binaries are stripped)

Extract the ZIP and copy:

```text
assets/01-flip-tiles-vanilla/  →  assets/vendor/flip-tiles/
```

then ensure `src/configuration.js` `portableImage()` accepts `blob:` URLs (see this tree). Keep `WEBSITE-USE.md` and `THIRD_PARTY_NOTICES.md` with the site; do not redistribute the package as a standalone asset collection.
