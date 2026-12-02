# Phase 13.5.0 — versioned landing reference snapshots

This is the capture prerequisite for Aggregate Heatmap Explorer, not the finished heatmap dashboard. No changes to the collector, public site, admin views or database. Only local Chromium captures are supported. The existing checkout must have clean tracked files and its assets must be installed (run npm install if missing). Keep the local PHP server running on 127.0.0.1:8001. Use a second PowerShell window in the repository.

## Install once
    python -m pip install -r scripts/requirements-heatmap.txt
    python -m playwright install chromium

The pinned Python dependency is separate from the existing npm dependencies.

## Quick smoke run
    python scripts/test-heatmap-snapshots.py
    python scripts/capture-heatmap-snapshots.py --profile desktop --theme dark --section why-partner

## Full capture
    python scripts/capture-heatmap-snapshots.py --url http://127.0.0.1:8001

Default profiles: desktop 1920x1080 (fine pointer); tablet 820x1180 (touch); mobile 390x844 (touch). CSS viewport, device scale factor 1, both dark/light themes. Options --profile, --theme, --section can be repeated to select a subset. --chromium-path selects an installed Chromium for diagnostics; default is Playwright's installed Chromium.

Coverage:
- Hero: p0–p10 via actual document scroll and controller, viewport reference only; if static, capture static reference without inventing states.
- Beyond the design, white-label partnership and footer: entire section.
- Capabilities: Print, Fabricate, Install tabs.
- How we work: actual A1–A4 horizontal navigation where available; desktop captures all four cards in its actual combined layout.
- Testimonials: all actual review pages for each viewport.
- FAQ: all 4 groups × 3 questions plus collapsed states where the current UI supports them.
- Inquiry: steps 1–4 and confirmation dialog, with synthetic form content and an intercepted success response, never a database submission.

## Output
Ignored local directory tests/artifacts/heatmap-snapshots/<layout>/<git-short-sha>/<UTC-run>/.
PNG images are organized by profile, theme, section and observed state. manifest.json is atomically updated during capture. It records the requested matrix, full Git commit, collector hash, layout version, Chromium version, actual section rectangle and viewport, nested horizontal scroll positions, image dimensions and SHA-256 hashes. The tracker state function is reused from the checked-out collector source, and actual state/theme/viewport/geometry are checked around each screenshot. A selection of served asset hashes must match the checkout; this is not a cryptographic proof that every server-rendered asset matches.

The default run requests the full matrix. A filtered run can be complete for its requested subset but is not a full library. Errors are recorded, processing continues with other sections/profiles, and incomplete runs exit nonzero. Failed/unstable images are not included as valid snapshots. Review the manifest errors and images before approving the library. Run again after UI changes; no previous run is overwritten. Do not force-add artifacts or deploy this directory. Send the generated manifest and, after reviewing the images, a ZIP of the run directory for integration. Keep actual user data out of all reference files.

## Privacy and compatibility
Fresh ephemeral browser contexts, no account login, no production URLs, blocked third-party traffic, blocked mutation requests, no analytics requests, and one explicitly intercepted inquiry response in the form test. No real customer data or writes. Decorative motion is disabled while keeping the hero controller's real motion mode; the section screenshots hide the floating header without changing its layout. Screenshots contain synthetic form values only in the review/confirmation reference. All are marked overlay_eligible=false because the existing stored events have coarse viewport buckets, not exact viewport dimensions, layout signatures, and state-specific geometry. Hero and inquiry are never spatial overlays. Do not claim pixel-accurate matching or combine incompatible states. Future explorer can use these as labeled visual references and normalized grids until compatibility can be demonstrated.

## Verification
Python compilation, URL/route decision tests, guard simulation, and a real Chromium PNG capture of an isolated 390x1000 CSS-pixel fixture passed. Fixture verifies hash, PNG size, section geometry and rejection of a mismatched state. Full landing state sweep has not run in this environment: the browser blocked direct loopback navigation. Run the quick and full capture locally; review errors before moving to overlay integration.

Phase 13.5.1 adds a private-library importer and read-only Aggregate Heatmap Explorer. See PHASE13.5-HEATMAP-EXPLORER.md. The submitted full run of 266 references (c861cec0) was verified against PNG dimensions and SHA-256; the three-image quick run is not a full library.

Phase 13.5.2 separates logical analytics regions while retaining physical shared-stage screenshots. The capture contract checks the new 10-region registry and continues capturing the original 9 physical units; no change to file names, layout ID or full 266-image import matrix.
