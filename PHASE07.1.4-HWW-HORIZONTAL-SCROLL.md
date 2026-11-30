# Phase 07.1.4 — Responsive How We Work process rail

## Scope
Only How We Work is changed. Desktop keeps its four-column grid, original copy, artwork, stage timings and 16-second scheduler. The earlier Phase 07.1.3 layout-polish patch is independent and may remain applied. No Hero, Partnership, Beyond Design or Our Capabilities changes.

## Responsive behavior
- <=440px: 1.15 stages visible; 441–600px: 1.25; 601–1024px: 2.2; coarse-pointer 1025–1366px: 3.2. Other widths retain the existing desktop four-column grid.
- Native horizontal overflow, a visible native scrollbar where the OS permits, proximity scroll snapping, no auto-scroll, no gesture interception, no library or continuous animation frame loop.
- Continuous artwork and rail boundaries, with rounded outer ends only. Existing pulse halo, artwork and overlays are not changed.
- Mobile/tablet navigation exposes the selected stage, count, four clickable progress segments and previous/next controls with 44px touch targets. The board is keyboard navigable (Left/Right/Home/End). No-JS users still have native scrolling and all stage content.
- User-selected stage alone plays when its artwork is sufficiently visible; on scroll it stops, on settle it resumes the selected stage with the existing per-stage duration and rest. Programmatic navigation respects reduced motion and motion-off, does not scroll vertically or leave blank filler at the end. The selected stage may change without scrolling if already visible at the final tablet position. Progress represents location in the process, not proof of task completion.
- Existing document visibility, dialog, portfolio, motion preference and page lifecycle guards remain. Desktop timer still uses its original forward scheduling.

## Local verification and known limitation
GitHub connector failed to retrieve current checkout. This patch was developed from the available Phase 07.0 source patch plus known later scheduler and markup/spacing anchors. It deliberately edits only narrow source contexts. The original WebP images and isolated reconstructed component were used in Chromium, with representative theme tokens and a stub for the unrelated kinetic-text module. It is not a full site checkout or test of the final artwork/overlay versions. Actual branch compatibility, current fonts, iOS Safari and full-page regression need verification locally.

Passed: PHP syntax, JS syntax, four isolated Node tests (two original scheduler tests and two navigation tests), eight Chromium viewport sizes in both themes, single-row responsive geometry, desktop cycle, motion lifecycle, mobile buttons/keyboard/manual scrolling, tablet selection at clamped positions, resize to desktop, static no-JS content. The updated repository browser runner retains earlier regression assertions when applied to the real checkout.

## Apply and verify
From the existing project branch, after reviewing git status:

```powershell
git apply --check "$HOME\Downloads\production-partners-phase07.1.4-hww-horizontal-scroll.patch"
git apply "$HOME\Downloads\production-partners-phase07.1.4-hww-horizontal-scroll.patch"
git diff --check
php -l components/how-we-work.php
node --check assets/js/how-we-work.js
node --test tests/how-we-work.test.mjs tests/how-we-work-scroll.test.mjs
python tests/how-we-work-isolated.py
```

If any context check fails, do not force apply or overwrite the existing source; inspect the local diff first. No GitHub commit or deployment was performed.
