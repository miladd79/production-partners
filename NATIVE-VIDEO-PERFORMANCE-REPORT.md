# Phase 01.9.4 — Native colour video & taller live cards

Baseline: archived Phase 01.9.1 + applied 01.9.2 live-card visibility hotfix + approved 01.9.3 hybrid-scroll patch. Not a copy of any unprovided later Cursor edits.

## Changes / source audit
- Native HTMLVideoElement replaces the fullscreen Flip Tiles/WebGL path for both media modes. Image mode is a normal colour still with existing scroll cards. No vendor stylesheet/import/host or runtime grayscale. Legacy vendor files and their archival unit tests remain on disk for rollback; they are not fetched by the application.
- Colour poster remains underneath the native video; opacity is switched only when a usable decoded frame exists. Responsive picture sources/preloads prevent the unnecessary desktop poster request on mobile. Normal project assets unchanged.
- Four card fronts still share one decoder and one cover master. Canvas contexts are cached; the master is capped at a 1920px long edge, without DPR multiplication. Stable per-slice backing stores are allocated only on real stage geometry changes. CSS cover preserves proportions as cards become taller. Only front-facing slices are drawn. Video frame callbacks drive updates; duplicate timestamps are skipped. Scroll rendering does not repaint all video pixels on every event.
- Playback requested only when visible, respecting user pause, reduced motion, visibility, and autoplay failure. One pending play promise. Decoder/panel loop suspends when no video front is needed. Debug overlay reports dropped/total video frames when available; panel diagnostics expose draw and resize counters.
- Avoid repeated geometry writes at the same progress; remove document-wide ResizeObserver. Retain hybrid scroll, native scrolling, typography entrance, project grid and rotation formula. Remove live backdrop blur in video mode for header/eyebrow/pause control; tinted glass header appearance retained with a darker translucent fill (deliberate visual/performance tradeoff). No changes to media masters.
- Independent split height targets: full desktop 84%, compact 80%, mobile 82% of stage, limited by header, bottom and tilt allowances. Existing width and rotation retained; final gallery unchanged. At 1440×900 actual isolated test: each card 746px tall.

## Verified in this environment
- Node unit tests 25/25 (including legacy adapter tests, geometry, frame routing, duplicate-frame avoidance and pending-play cancellation).
- PHP and JS syntax checks; CRLF-aware git diff check.
- Isolated Chromium DOM test: actual PHP-generated markup, actual CSS and JS modules imported using data URLs, stream-copied excerpt of V2. Native colour playback; no panel loop before separation; aggressive wheel reaches four cards; stage2 card height 746px; stationary card draw counter 21→40, resize counter stays 5; visible screenshot RGB differences per card approximately 64.42, 76.35, 62.57, 53.29; no resize count increase during rotation; video suspends after rotation and resumes on reverse. No page errors in this test.
- Actual HTTP navigation attempt blocked by Chromium environment (ERR_BLOCKED_BY_ADMINISTRATOR), so integrated HTTP/browser tests, true frame-rate baseline, real mobile GPU performance, Safari/Firefox, full 42s playback and full-page visual regression remain outstanding. The native DOM test does not include real network/font load or GSAP scripts. These are NOT reported as passed. No claim that all lag is eliminated; encoded video cadence and hardware/network limits remain independent factors.

## Local verification
- `node --test tests/*.test.mjs`
- `python tests/native-video-isolated.py` (requires PHP, FFmpeg, Playwright, Pillow, Chrome; set CHROMIUM_EXECUTABLE if needed).
- Start PHP server and run `python tests/video-hero.py` and `python tests/stage-scroll.py` using BASE_URL. Run current first-paint, responsive, header, scroll-reset and typography tests. The legacy `tests/flip-tiles-integration.py` expects a removed feature and is historical, not an active acceptance test.
- Profile Chrome Performance with debug overlay disabled; compare long tasks, frame pacing, dropped video frames, memory and paint cost at idle, split, rotation, gallery, reverse, cold load and mobile. Check actual Firefox/Safari on hardware. Do not conflate V2 source stutter with runtime rendering.

## Install
Apply the incremental patch only after 01.9.3-hybrid-scroll, or use the cumulative patch on 01.9.2 alone. Do not apply both. Neither patch contains media or vendor binaries. Preserve unrelated changes and validate with git apply --check first.
