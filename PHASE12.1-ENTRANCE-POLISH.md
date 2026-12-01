# Phase 12.1 — Earlier content entrance and refined footer trace

- Replace the distorted SVG trace and circle nodes with a one-pixel responsive CSS rail and a restrained accent sweep. The six-second loop has an idle interval and runs only while the rail is visible, the document is visible, and motion is allowed. The four-second logo loop, layout, navigation and contact links are unchanged.
- Standard kinetic text triggers move from 70% to 96% of viewport height; early text from 84% to the viewport edge. Structural reveals trigger at 99% instead of 85%. Copy delays are bounded to 100ms plus at most 140ms stagger; quick copy finishes its own movement in at most 280ms. Direct-child-dependent eyebrows and headings use whole-element motion or separate line spans, preserving their original flex and typography.
- How We Work stage IDs, titles and body copy reveal at the viewport edge, with only 35ms delay on body copy. Beyond the Design, Our Capabilities, Partnership, Testimonials and FAQ share the earlier text/structural triggers. Capability metrics, review entrances, FAQ cards and the Project Handoff coordinated entrance also start or complete sooner. The Project Handoff artwork still waits for the entrance and its own viewport gate. Hero, illustration cycle timings, scroll ownership, and navigation remain unchanged.
- Existing reduced-motion, offscreen and document-visibility behavior remains supported. No new dependencies.

Small vertical exit margins account for the reveal translation at the viewport edge, so an entrance is not cancelled merely by its own initial transform.
