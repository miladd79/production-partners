# Phase 07.1 — White-label Partnership / Partnership Connection

## Scope
- Value-oriented copy refinement in How We Work; existing title, four step names, visuals, animation and scheduling unchanged.
- Replaces the temporary final CTA section, retaining its next-section hook, with a single compact partnership statement before the footer.
- Two conceptual collaborators connect to one shared project, followed by three customer benefits: Your brand, Your team, Your scope.
- Reuses existing design tokens, fonts, contact configuration and arrow icon. No new dependencies, raster assets, global tokens, Hero/portfolio modifications or scroll interception.
- Finite decorative CSS motion on diagram entry, not an infinite loop. Static content available without JS; respects shared motion preference, reduced motion, document visibility, portfolio/dialog and page lifecycle.
- Copy invites discussion of single-service or coordinated scope instead of asserting that every service is available independently. No new confidentiality, non-solicitation, delivery time or commercial guarantees. The client should confirm actual white-label terms and standalone service availability before launch.
- CTA uses existing configured mailto destination; final Project Enquiry form is intentionally not implemented in this phase. The contact address still needs business confirmation as noted in config/site.php.
- Based on 69dfa51 (Phase 06.3 live canvas optimization), preserving that commit.

## QA
Source integration and scoped selectors checked before commit. Focused Node and isolated browser tests supplied; neither the executable test suite nor visual browser regression was run in this GitHub-only edit. No deployment or main merge.

```powershell
php -l components/partnership.php
php -l components/how-we-work.php
php -l index.php
node --test tests/partnership.test.mjs
python tests/partnership-isolated.py
node --test tests/*.test.mjs
```
