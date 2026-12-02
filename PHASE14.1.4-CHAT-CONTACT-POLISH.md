# Phase 14.1.4 — Chat row and contact form polish

Inactive chat rows use the theme surface, hover uses surface2, and selection uses surface3 with a green border and inset marker. Small row separation makes the list legible in light/dark themes.

The form now has one visible optional checkbox for email offers, unchecked by default. A concise support disclosure before Start conversation replaces the mandatory support checkbox; submitting the form acknowledges that disclosure. The hidden notice field preserves the existing API contract. Email offers remain separate and explicit; starting a chat without checking the box grants no marketing consent. New offer wording records chat-email-v2 for opt-ins; older clients retain v1. Existing retention rules and saved marketing preferences are unchanged. Before production, publish a full privacy notice describing actual chat retention and contact handling.

No migration required. Check both themes and mobile widths; submit without and with the optional checkbox and verify Chat Contacts records Support only and Opted in respectively. Run node --test tests/chat-contact-polish.test.mjs and existing chat suites. Browser and database tests remain local verification tasks.
