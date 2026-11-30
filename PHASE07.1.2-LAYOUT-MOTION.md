# Phase 07.1.2 — Layout and motion refinement

- Shared SVG brand animation and the diagram now repeat on a synchronized 3-second CSS timeline. Diagram draws icons, sends signals, scans the result and draws the check. Offscreen diagram, hidden tabs, motion-off, reduced motion, portfolio/dialog and page lifecycle remain guarded. Header brand motion has its own visibility/dialog guard. No new timer or continuous JS loop.
- Partnership now precedes How We Work; compact junction spacing follows the new section order. Your team copy is shortened without changing its meaning.
- Mobile navigation: 76px header, 68px for compact tablet navigation and 64px for short landscape, equal left/right tracks, menu left, logo centered, theme toggle right. Existing menu CTA and no-JS navigation retained.
- Beyond Design photo only: +32px width on desktop (16px each side); underlying media width, photo height budget, glass row and navigation widths are unchanged. Mobile retains original frame width. Uses container units where supported.
- SVG artwork, original customer copy elsewhere, Hero engine, and prior process animations are unchanged.
- Source assertions and CSS structural checks performed; executable Node and browser regression tests have been updated but require a complete checkout and have not been run in this remote editing session.
