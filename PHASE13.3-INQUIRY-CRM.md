# Phase 13.3 — Project Inquiry CRM

**Status:** live development implementation; integration/browser QA still required before production. Single real console, no demo data.

## Upgrade existing local installation (Windows / Herd)
Stop the PHP server; keep Docker Desktop and the existing MariaDB volume running. Back up the database before non-disposable migrations. From the checkout, run:
    
    git pull --ff-only origin feature/phase07-how-we-work
    powershell -NoProfile -ExecutionPolicy Bypass -File .\dev\console-local.ps1 -Action Migrate
    powershell -NoProfile -ExecutionPolicy Bypass -File .\dev\console-local.ps1 -Action Serve -Port 8001

Do not rerun Setup for an existing administrator; do not delete the volume. The additive migration 13.3.001 runs under the existing migration lock and does not change credentials or existing records. Four new tables: project_inquiries, inquiry_services, inquiry_notes, inquiry_rate_limits. Use existing login at /partner-console/. Overview metrics and Project inquiries are based on actual records.

## Public form
Approved service selection, step 2 details, review and SVG motion retained. Confirming sends JSON to POST /api/inquiries/; same-origin HTTPS or localhost, size limit, field allowlists, server validation, transaction, random idempotency key, keyed canonical payload hash, request limit of 10 accepted submissions per network bucket / 15 minutes. Failed or ambiguous submissions show retry; same payload retains its key in the current page. Receipt reference is rendered only after DB acceptance. Reloading the page loses the in-memory retry key. Direct email remains a fallback, not a separate demo. No file uploads.

Submission retains name, company, email, phone, brief, project stage, timeline, selected services, status, UTC timestamps, coarse user-agent browser/device labels. No raw IP stored in CRM, no full user-agent retained, no tracking cookies, no visitor analytics and no session linkage. Rate bucket uses keyed network digest and is pruned by existing CLI Prune action after one day. Labels are estimates. Browser-supplied metadata is not identity.

## CRM
Actual inbox, search (reference/name/company/email), status filter, sort, 20-row pagination; detail view, contact data, Toronto timestamps, seven workflow statuses, internal notes and status history, new-request count in sidebar, overview counts, CSRF-protected filtered CSV export (up to 5,000 rows; spreadsheet-formula neutralization). No permanent delete or bulk update yet. Existing administrator settings remain. All management actions require real server-side session and completed initial password change. Public submission does not require admin credentials.

In-panel count is the notification mechanism in this phase. No external email is sent automatically; outbox/mail transport is deferred until configuration and delivery requirements are confirmed. Receipt does not claim notification delivery or a response deadline.

## Tests
Local verification before commit: PHP inquiry core 20 checks, existing auth core 17 checks, 9 HTTP rejection/failure-path checks (including unavailable DB), JavaScript parse and four source regression assertions plus a simulated retry/receipt flow. PHP service and endpoint were linted against matching Git blob hashes. These are not successful database insertion or full browser integration tests.

    php tests/inquiry-core-test.php
    php tests/console-core-test.php
    node --test tests/project-handoff.test.mjs
    python tests/inquiry-http-test.py

HTTP test intentionally creates two requests; use disposable local database, not production. Manually check submission from all device sizes, retry after network failure, duplicate request key, invalid input, CRM list/search/status/note persistence, export, and login security. Confirm no animation or scroll regression. Do not represent these checks as passed until executed.

## Production requirements
Review applicable privacy/retention and publish an approved notice, secure DB/session configuration, TLS, request limits, reverse-proxy behavior, access logs (exclude inquiry bodies and redact admin query strings containing search terms), deny direct access to non-public files, backups, data deletion procedures, abuse controls and worker/email configuration. No analytics collection enabled. Local PHP server is not for production. The rate limit does not replace edge-level bot/DDoS controls.

## Phase 13.3.1 — submission diagnostics and confirmation dialog

The form uses the explicit `/api/inquiries/index.php` PHP endpoint (no directory rewrite required). Existing `/api/inquiries/` remains valid where directory indexes are supported. Failed 503 responses contain a random error ID; PHP logs that ID, exception class and sanitized SQLSTATE/driver codes, never request values. Loopback failures include schema/database guidance. Run `powershell -NoProfile -ExecutionPolicy Bypass -File .\\dev\\console-local.ps1 -Action Check` for a read-only readiness check; if a migration is missing, use `-Action Migrate` and recheck. Serve also checks readiness and warns without altering DB or preventing the public landing from starting. No new migration or admin reset is necessary for this patch.

After verified receipt, the native top-layer dialog opens with an original isometric SVG assembly and stamped checkmark. Escape, close, Done and intentional backdrop click dismiss it; CSS locks document scrolling only while the dialog is open. Focus returns to the inline confirmation control. Reduced-motion and global motion-off are respected. The existing inline receipt is retained for browsers without dialog support and after dismissal. A confirmed receipt is separated from presentation errors so it cannot be mistaken for a failed DB write. Retry keys remain in memory for the same payload; never display a success modal for a network/HTTP failure. Verify on actual desktop/mobile browsers and against MariaDB before release.

## Phase 13.3.2 — compact receipt, source context and CRM dialog

New references are `PP-` plus eight cryptographically random Crockford-style Base32 characters (11 characters total). Existing 23-character references and idempotent receipts remain valid; no data rewrite. Unique constraint remains authoritative; duplicate-key conflicts without a matching request key retry allocation up to five times. Receipt copy is a keyboard-accessible button with a live toast only after the clipboard reports success; fallback attempts legacy copy. SVG loops every four seconds only while open, with existing motion preferences respected.

Run `-Action Migrate` then `-Action Check` before Serve. Migration 13.3.002 adds three nullable attribution columns, preserving older data. The page snapshots referrer hostname and bounded UTM source/medium at module initialization. Only recognized source labels, validated external hostname and allowlisted medium are persisted; arbitrary tags become Tagged campaign. Full URL, path/query, tracking IDs and raw IP are not stored in the CRM. Missing referrer can mean direct entry or a browser privacy restriction, not proven direct traffic. Legacy submissions show Not recorded. No visitor cookies, cross-visit attribution or analytics tracking is enabled. Source is client-reported and unverified. CSV includes the source context.

Inquiry row activation opens a native dialog with an authenticated, on-demand HTML fragment. Status and note forms submit with existing CSRF protection and refresh the detail within the dialog. Inbox refreshes after edits on close; direct detail URLs remain a no-JS fallback. CSP permits same-origin external JS and fetch only. Test actual MariaDB migration, retry and clipboard behavior, keyboard/focus, mobile layouts and session expiry locally before deployment.

Pre-commit verification: PHP inquiry service and tests matched the Git blob hashes and passed lint plus 27 core checks; 17 existing auth checks passed. JavaScript syntax and seven source-level regression checks were run. No database integration or actual browser clipboard/dialog rendering was performed in this environment. Landing and console assets have versioned URLs to avoid loading a stale client that rejects new short references.

## Phase 13.3.3 — inquiry record layout

Reorganized the detail dialog into a client identity/status header, Overview (project, acquisition, contact, technical context) and Notes & activity tabs. Tabs are progressively enhanced with keyboard navigation, selected state, and separate note composition and timeline. Existing forms, authentication, fragment loading, and refresh behavior are retained. On successful or rejected updates the tab and unsaved note draft are preserved as appropriate. Without JavaScript both sections remain readable on the direct detail page. No new migration or data changes. Actual browser layout and interaction require local QA.

## Phase 13.3.4 — compact single-column detail dialog

Overview and Notes & activity now use one full-width section per row. Overview order: Project details, Contact information, Acquisition source, Submission context. The description has an explicit Project brief label. Maximum dialog width is 840px (previously 1100px), with responsive side margins and unchanged native scrolling. Status select and Update button share a 38px border-box height. Short field groups within a section may remain side-by-side for density, and stack on narrow screens. Existing data, actions, tabs and authentication remain unchanged. Only the CSS asset version was incremented. No migration required. Source-level regression checks passed; actual browser rendering is pending.
