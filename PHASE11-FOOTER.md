# Phase 11.1 — Closing the Loop

Integrates the approved footer prototype after Project Handoff, replacing the legacy inline footer. The layout, SVG icons, light/dark palette and responsive column structure are retained. The original logo uses the shared `pp_brand_logo('footer')` helper and is not a link. The dedicated Main website link remains.

- Phone: +1 416 303 4256, from `config/site.php`; the tel, WhatsApp and Telegram URLs derive from the same number. Map link uses the existing `config/testimonials.php` source URL. External destinations open in a new tab where appropriate. Account availability and external destinations have not been independently verified.
- Logo animation repeats every 4 seconds only while the logo is visible and the document is active. The entrance is one-shot. Both honor the existing `pp-motion-change` event, stored motion preference and system reduced-motion setting.
- Back to top uses a 36px visual ring with a minimum 44px target and native fragment fallback; it moves focus to the main content and uses smooth scrolling only when motion is allowed.
- The requested Pause motion footer control and its obsolete skip link are removed. System reduced motion remains supported; no new visible global pause control is added. Revisit the global motion controls during the final accessibility audit (continuously looping decorative animations may require a user-operated pause mechanism).
- Uses actual existing section IDs; no preview controls, external libraries or changes to the inquiry form.

Tests: `node --test tests/footer.test.mjs`. Check PHP lint and the rendered footer in Chromium at desktop/mobile sizes. Full-page integration, Safari and physical device testing remain separate.
