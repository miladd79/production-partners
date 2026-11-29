# Phase 01.9.6 — First-paint stability

Baseline: supplied production-partners.zip, with native full-colour V2 video and hybrid scroll sensitivity (420 / 340 / 0.25). No media master, scroll timing, card geometry or portfolio changes.

## Evidence and diagnosis

Recording: 1920×906, approximately 22.46 s, 30 fps nominal. Reloads near 11.2 s, 15.1 s and 20.0 s. White navigation frames precede styled dark content and the opening turf poster. A browser-owned navigation blank cannot be guaranteed away by CSS. The dark interval is consistent with an external poster that has not yet decoded; a recording cannot prove network/decode causality.

The baseline changes compact header/typography tokens only after HeroController applies data-motion-mode. Mobile no-JS header layout persists until main.js sets body.js, even though the synchronous head script already sets html.js. Both layout changes reproduced using actual PHP HTML and CSS in isolated Chromium with delayed module execution. At 1536×705: shell x/y/w/h 48/18/1440/70 → 24/12/1488/60; title 67.68 → 59.22 px. At 390×844: shell height 113 → 56 px. Fixed CSS media rules match the existing responsive mode thresholds; compact brand dimensions are also set before controller execution. Explicit shell height and reserved play/pause footprint stabilize dimensions. Keep no-JS nav fallback if both JS markers are absent.

Both fonts remain preloaded and self-hosted. font-display: optional intentionally permits a stable fallback for a navigation when fonts miss the early rendering window, instead of swapping after paint. This is a design tradeoff; verify on real cold cache. Remove duplicate fonts.ready refresh registration in main.js (controller retains its own).

## Media

Add a small inline WebP preview of each configured V2 poster (31,808 and 31,594 bytes before Base64). The full-quality poster is unchanged. A generated path-keyed PHP manifest supplies the matching responsive preview; adds about 85 KB uncompressed HTML, no separate preview request. The preview is a low-resolution backup, not the final hero image. The actual poster is still preloaded, with media queries aligned to the configured breakpoint. Native video gets the matching poster attribute and a separate presentation-ready flag: requestVideoFrameCallback where available, two animation frames and a bounded 250 ms fallback for callback throttling. This is not proof of compositor output; it prevents normal reveal on metadata/decoded readiness alone. Old callback generations are invalidated on source switch/destroy. Autoplay rejection retains the poster. No new continuous loop.

When replacing the video/poster version (e.g. V6), update config/media.php, then run `python scripts/build-hero-previews.py` with PHP CLI and FFmpeg available. Regenerate even if the poster filename is reused. If paths do not match the manifest, the preview is omitted rather than showing an unrelated project. Original assets are never rewritten.

## Verification

- 28 Node unit tests passed (including presentation readiness and stale callback).
- Actual PHP-generated markup, CSS, bundled fonts, boot and controller modules in isolated Chromium: stable header/logo/CTA/content/title geometry before/after delayed controller at 1440×900, 1536×705, 1280×550, 390×844 and 390×650 (last with fonts unavailable); inline preview remains available with full poster/video intentionally unavailable. This does not simulate real font network latency.
- Existing entrance-first-paint.py: full/compact/mobile, reduced motion, missing boot, early scroll all passed.
- Existing native-video-isolated.py: native video displayed; four live cards at 746px height, moving pixels on every card, draw count increased with fixed allocation, suspension/reverse pass.
- PHP syntax and patch application checked.
- Integrated HTTP navigation/reload, actual Chrome/Firefox/Safari and network throttling are outstanding: Chromium environment rejected local HTTP navigation with ERR_BLOCKED_BY_ADMINISTRATOR. Do not claim browser navigation white flash is eliminated. The isolated test validates the actual app geometry, not browser chrome or real HTTP reload behavior.
