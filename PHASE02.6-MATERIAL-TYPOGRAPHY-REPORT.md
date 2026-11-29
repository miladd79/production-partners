# Phase 02.6 — Material Typography

Base: Phase 02.5 (reconstructed from latest supplied project and prior patches).

## Design
- Initial slogan: DESIGN. BUILD. TOGETHER.
- Second: IMAGINE. CREATE. WITHOUT LIMITS.
- Third: INSPIRE. DELIVER. WITH PRECISION.
- Three transitions return to the initial slogan, then stop for the page lifetime.
- Existing Kinetic Text and Element Reveal must finish; at least 85% of the title must be visible before each hold/transition. 4000 ms hold, 650 ms dissolve, 700 ms reassembly. Leaving the viewport interrupts the transition, restores the last committed face and restarts the hold on return. Extremely short viewports may intentionally remain static.
- Native HTML during holds; stable original word footprint, aligned alternative text, and original BUILD shadow. Longer alternatives fit without layout changes; glass letters may use 82% of glass width.
- One temporary transparent Canvas 2D; ink sampled only at each transition boundary, no RAF during holds, offscreen or after completion. No React, dependencies, WebGL or extra media. Canvas during transition uses flat colored particles (not physical 3D extrusion). Short native/particle blend at boundaries.
- Visible temporary Stop text animation control and Escape stop; no reflection control restored. Reduced motion and forced colors bypass animation. Heading accessible name stays the original slogan; alternative visual phrases are decorative, not live announcements.

## Source provenance
Adapted specifically for the website from the supplied Mistquay vanilla prototype's documented behavior and raster sampling, directional progress, particle displacement/fade approach. Does not mount or redistribute the original standalone asset. Supplied WEBSITE-USE.md permits modification/use in commercial client sites. No additional external runtime.

## Verification
- Node unit tests 36/36.
- Actual PHP-rendered markup and project CSS/fonts in isolated Chromium: 1440×900, 1536×705, 768×1024, 390×844, 320×640. Accelerated test timing verified exact three committed transitions, visible canvas pixels, bounds and stable element geometry (<1 px tolerance), native text restoration and canvas cleanup.
- Offscreen interruption, stop button and reduced motion passed.
- Existing beyond-design-isolated.py, kinetic-text-isolated.py and element-reveal-isolated.py passed.
- Full Windows HTTP integration, Safari/Firefox, physical device frame pacing not tested. Visual rasterization and performance may vary by browser. The prior continuous reflection is unchanged and is not controlled by the text stop control.

Run: `node --test tests/*.test.mjs`, `python tests/material-typography-isolated.py` (PHP CLI, Playwright Chromium required; optional CHROMIUM_EXECUTABLE environment variable).
