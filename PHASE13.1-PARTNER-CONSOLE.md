# Partner Console — Phase 13.1

> **Superseded by Phase 13.2.** This file is historical design documentation only. The demo route and demo login no longer exist. Follow [the current real-console setup](PHASE13.2-PARTNER-CONSOLE.md) instead.

**Status:** UI/UX preview integrated for opt-in local review; not a production admin panel.
**Project:** I as Idea / Production Partners. Proposed administration route: `/partner-console/`.
**Design basis:** existing architectural green / Canadian red brand, original logo geometry, dark and light palettes, PHP landing page, English (en-CA) interface. Space Grotesk and Manrope are desired project fonts; this self-contained HTML preview uses installed fallbacks where unavailable.

## Local review — Windows / PowerShell

From the repository root, with PHP available on PATH:

```powershell
$env:PP_ENABLE_CONSOLE_PREVIEW = '1'
php -S 127.0.0.1:8000
```

Open http://127.0.0.1:8000/partner-console/ and sign in using `demo` / `DemoConsole!`. The existing public landing remains at http://127.0.0.1:8000/. The preview requires the PHP built-in server, an explicit environment opt-in, a loopback client and a localhost Host header. It is rejected by default; do not expose the development server or deploy it as real admin authentication. Stop PHP with Ctrl+C and remove the opt-in with `Remove-Item Env:PP_ENABLE_CONSOLE_PREVIEW -ErrorAction SilentlyContinue`.

### Optional local database preparation (Docker Desktop)

Phase 13.1 uses only synthetic in-memory data. The following creates an empty database for Phase 13.2; it does not persist demo changes, create the application schema, or enable real login. Run in a second PowerShell terminal in the repository root. Start Docker Desktop first.

```powershell
$dbEnv = '..\production-partners-db.local.env'
if (-not (Test-Path $dbEnv)) {
    @(
        "PP_DB_PASSWORD=$([guid]::NewGuid().ToString('N'))$([guid]::NewGuid().ToString('N'))"
        "PP_DB_ROOT_PASSWORD=$([guid]::NewGuid().ToString('N'))$([guid]::NewGuid().ToString('N'))"
    ) | Set-Content -Encoding ascii $dbEnv
}
docker compose -p pp-console-dev --env-file $dbEnv -f dev/compose.console.yml up -d
docker compose -p pp-console-dev --env-file $dbEnv -f dev/compose.console.yml ps
```

The credentials file is deliberately **outside the document root and Git checkout**. Keep it private, do not overwrite or share it. The MariaDB 11.4 container binds port 3307 only to loopback and uses a persistent named volume. It may need time to initialize on first launch. For database inspection, open the local env file privately to read `PP_DB_PASSWORD`, then use:

```powershell
docker compose -p pp-console-dev --env-file $dbEnv -f dev/compose.console.yml exec db mariadb -u pp_app -p production_partners
```

Enter the application database password when prompted, then execute:

```sql
SELECT DATABASE();
SHOW TABLES;
EXIT;
```

An empty table list is expected until Phase 13.2 migrations. Database connection parameters for future implementation: host `127.0.0.1`, port `3307`, database `production_partners`, user `pp_app`. Never reuse demo login credentials for database access. Stop the local database with `docker compose -p pp-console-dev --env-file $dbEnv -f dev/compose.console.yml stop`. Keep the volume; do not use `down -v` unless you intend to delete its data. Existing volumes retain their initial passwords even if the env file is changed.

### Integration verification

PHP lint and HTTP gate checks passed: default 404, opt-in localhost exact approved HTML body, non-local Host rejected, POST 405, HEAD 200 and direct CLI rejected. Chromium rendered the exact PHP response, logged in, and checked all six internal views at 390 and 1440 px with no document overflow or JavaScript errors. Docker Desktop/MariaDB could not be started in the test runtime; the compose configuration and initialization commands remain to be verified locally. No production deployment, analytics tracking, real form submission or database connection has been enabled.

## 1. Prototype scope and review paths

Open the local preview at `/partner-console/` using the setup below. Use demo username `demo` and password `DemoConsole!`, or Use demo credentials. This is a purely client-side demonstration with no real authentication, collection, server submissions, or persistent credential storage. Do not enter real credentials or client information. Refreshing resets the demo. All 180 visitor sessions and 20 submitted inquiries are synthetic; the demo reporting end date is December 2, 2026. A seven-day filter and a thirty-day filter apply a consistent cohort. The demo status changes and notes do not affect a real CRM.

| View | Review workflow |
|---|---|
| Login | Correct/incorrect demo login, show/hide password, theme, logout |
| Overview | Reporting period, activity chart, device share, recent requests, section reach |
| Project inquiries | Search, status filter, sort, detail drawer, internal notes, status changes, CSV export |
| Heatmap explorer | Aggregate / Individual; click, scroll, movement, engagement; device, source, component state, converted-only filter, overlay opacity, event count vs unique-session count |
| Visitor sessions | Device and ID search, individual timeline, linked demo inquiry, open corresponding heatmap |
| Conversion funnel | Required-stage cohort; optional service selection reported separately; device conversion; section reach |
| Settings | Demo password change, appearance, collection preferences, proposed retention, readiness checklist |

Heatmaps use previous isolated section screenshots (How We Work, Testimonials, FAQ, Project Inquiry, Footer) when available. They are **reference images, not current live-page screenshots**. Tablet uses a scaled desktop reference if a device-specific screenshot is absent. Other sections and nonmatching component states use explicitly marked schematic references. All plotted coordinates are synthetic. Scroll and engagement colors describe section-level reach/active time, not measured pixel visibility. Pointer movement is not gaze tracking. The production overlay must use versioned, state-matched snapshots and compatible viewport groups.

## 2. Production architecture (proposed, not implemented)

Keep the current server-rendered PHP landing page and modular JavaScript. Prefer PHP 8.2+ or a currently supported release, PDO with prepared statements, MySQL/MariaDB, and first-party assets. Confirm actual hosting runtime, writable storage, TLS, cron, mail/SMTP and secret configuration before implementation. Do not add a framework solely for the console. Separate public assets and endpoints from private application configuration, database migrations, logs and backups. If the host's document root cannot be changed, enforce equivalent deny rules and verify they work. Do not rely on obscurity of the admin path.

```text
public landing + existing project-handoff component
    |-- POST /api/inquiries                 -> inquiry service -> database + notification outbox
    |-- POST /api/analytics/consent         -> consent management
    `-- POST /api/analytics/events          -> validated event batches -> raw events
                                                              |
                                                     scheduled aggregates
                                                              |
/partner-console/ -> session-authenticated admin routes -> authorized queries
```

Proposed routes (exact implementation depends on host routing):

| Method | Route | Access |
|---|---|---|
| GET / POST | `/partner-console/login/` | Public login form; CSRF, throttled attempts |
| POST | `/partner-console/logout/` | Authenticated + CSRF |
| GET | `/partner-console/` | Authenticated console |
| POST | `/api/inquiries/` | Public, validated, abuse-limited, idempotent |
| POST | `/api/analytics/consent/` | First-party consent management |
| POST | `/api/analytics/events/` | Valid consent, validated session, event/body limits |
| GET | `/partner-console/api/inquiries/` | Authenticated; filtered/paginated |
| PATCH / POST | `/partner-console/api/inquiries/{id}/` | Authenticated + CSRF; status/notes |
| GET | `/partner-console/api/inquiries/export/` | Authenticated; export audit; CSV formula neutralization |
| GET | `/partner-console/api/analytics/` | Authenticated; parameterized filters, aggregation |
| POST | `/partner-console/api/account/password/` | Authenticated + CSRF + current-password verification |

## 3. Data model

Proposed logical schema, subject to migrations and integration tests. UTC timestamps, Toronto time for console display. IDs are opaque and generated using cryptographically secure randomness when exposed publicly. Analytics IDs are not names or identities. Avoid persistent raw IP collection for behavior analytics; rate limiting may use a keyed, short-lived network identifier separately where necessary. Do not treat IP/browser as unique people.

| Table | Key fields / responsibility |
|---|---|
| admin_users | id, unique username, password_hash, must_change_password, session_version, timestamps |
| admin_audit_logs | admin_id, action, entity_id, outcome, occurred_at; no passwords or form body |
| project_inquiries | id, public_reference, unique idempotency key, name, company, email, phone, brief, stage, timeline, status, created_at, coarse browser/device metadata where justified |
| inquiry_services | inquiry_id, allowed service enum; unique pair |
| inquiry_notes | id, inquiry_id, admin_id, note, created_at |
| privacy_consents | opaque consent ID, scope/version, granted/withdrawn timestamps; minimal necessary evidence |
| visitors | random first-party visitor ID only after applicable consent, created/last_seen, expiry |
| visitor_sessions | opaque session ID, visitor ID, session start/end, coarse browser/device, viewport class, source allowlist, layout_version; session boundary proposed 30 min inactivity |
| analytics_events | unique event ID, session ID, sequence, validated event type, section_id, element_id, component_state, layout_version, relative x/y when applicable, timestamp, bounded numeric duration |
| inquiry_session_links | optional linkage of inquiry and analytics session only with appropriate disclosed lawful basis/consent; support unlinking and deletion |
| heatmap_aggregates | date bucket, layout_version, viewport class, section, state, event type, spatial bin, count and distinct-session aggregates; version-aware |
| notification_outbox | inquiry_id, pending/sent/failed, retry_after; mail transport separate from successful database receipt |
| settings | allowlisted configuration values, updated_by, updated_at |

Indexes: inquiry status + created_at; session start + viewport class; events session + sequence; events layout_version + section + state + date; unique event and inquiry idempotency keys. Do not retain client-side request payloads in access logs. Keep analytics and inquiry PII separate; permissions and retention differ.

## 4. Inquiry lifecycle

Preserve the approved Project Handoff form and its two steps plus review. Required fields: brief, name, email. Services, company, stage, phone and timeline remain optional. Client and server validation; cap lengths and allowlist service options. Submit after review to the same-origin inquiry API; store the record transactionally. Show a genuine confirmation and reference only after database acceptance. A notification failure is separate from the inquiry result. Prevent duplicate records on retry using idempotency; retain entered values on recoverable errors. No file upload in this first implementation. No-script fallback may remain direct email until a server-rendered form is integrated. Do not automatically associate an inquiry with a behavioral session without appropriate disclosure and permission.

## 5. Context-aware analytics design

- Stable tracking registry (not CSS text or arbitrary DOM HTML). Assign stable section and element IDs; track current explicit component state for Hero, service tabs, HWW horizontal stage, FAQ category/question, review page and inquiry step. Never capture typed text, field values, full URLs with unapproved query parameters, clipboard, arbitrary DOM snapshots, or admin activity. Allowlist referrer/source labels and campaign parameters; strip accidental PII. No hidden fingerprinting or cross-site tracking.
- Normalize click coordinates to the relevant stable target bounding box or section, including horizontal scroll state and sticky/transform effects. Save viewport bucket and layout/state version. Store the coordinate mapping contract before enabling collection. Ensure each historical snapshot matches the actual device/layout/state; otherwise disable precise overlay and expose only summary metrics. Full-page overview in production is a section-aware composition, not one blended X/Y image of incompatible layouts.
- Collect visible-section reach and bounded active time using IntersectionObserver and Page Visibility. Count active intervals only while visible/focused and recently interacting under a defined idle rule. Record scroll progress as a separate measure; sticky scenes need phase-specific measurements. Pointer samples only for supported fine-pointer devices; cap at a low frequency (initial proposal 5 Hz while active), coalesce duplicates, batch events, flush on visibility change using sendBeacon/fetch keepalive where available, and handle loss gracefully.
- Event deduplication by ID, schema limits, consent checks, request body limits, and rate limits. No frontend secret. Send timestamps as bounded relative offsets; record server reception. Never rely on client event data for security or billing. Exclude bots and developer/admin sessions using documented rules, without claiming perfect identification.
- Aggregate using compatible cohorts only. Display number of eligible sessions, session reach denominator, event count vs per-session count, and metric units. Distinct session counts cannot be summed across bins or days without deduplication; use query-time distinct counts or documented mergeable aggregates. Normalize heat intensity per selected map; no data is distinct from low intensity. Scroll reach and engagement use separate legends, not click-density units.
- Individual view displays pseudonymous session details and ordered allowlisted timeline, not a video replay or real identity. No connection to real data exists in Phase 13.1. In production, enforce access, deletion, and appropriate linkage rules. Analytics consent must be independent of form submission; visitors can inquire even when analytics is off.
- Initial retention proposal: raw events 90 days; configurable shorter period, withdrawal handling and deletion jobs. Keep only genuinely non-personal aggregates longer; consider small-cohort suppression and avoid exposing unnecessarily granular behavioral data. Legal/privacy requirements (Canada/PIPEDA and other applicable jurisdictions) must be reviewed before deployment, not assumed from this design.

## 6. Security requirements before launch

Create a single administrator through a protected installation/CLI workflow with a random password, hash via PHP password_hash (Argon2id when supported, otherwise supported secure default), and require change at first sign-in. Never commit production credentials, secrets or plaintext passwords. Disable installation route after bootstrap. Use generic login errors, rate limits, secure HttpOnly SameSite session cookies with HTTPS, session ID regeneration on login, idle and absolute expiry, session revocation on password change, CSRF for state changes, parameterized DB queries, output encoding, least privilege and audit logging. `noindex` is supplemental only; authentication is mandatory. Restrict exports and database backups, test spreadsheet formula injection, protect logs/secret files, and verify CORS/same-origin constraints. Add MFA in a later security iteration if appropriate. Backups and recovery plan must be tested. No claims that the prototype's local login is secure authentication.

## 7. Implementation order and gates

1. **13.1 — architecture + UI/UX (this deliverable):** approve layouts, labels, interactions, and storage/consent decisions. The approved preview and architecture are versioned; authentication and database integration remain Phase 13.2.
2. **13.2 — backend/auth:** confirm hosting, schema/migrations, install admin safely, session controls, test unauthorized access.
3. **13.3 — inquiry CRM:** transactional real submissions, admin CRUD/status/notes, notifications, CSV, error and idempotency tests.
4. **13.4 — tracking:** consent workflow, stable IDs, event registry, batch collector, no-form-value tests, performance budget and lifecycle checks.
5. **13.5 — aggregate maps:** versioned screenshots, compatible device/state cohorts, per-session counts, coverage and rendering validation.
6. **13.6 — individual maps:** session explorer and timeline, consent-aware linking/deletion, access restrictions.
7. **13.7 — conversion analytics:** required-step funnel (service selection optional), cohort and submission semantics.
8. **13.8 — final QA:** security, privacy, integrated desktop/mobile/Safari testing, performance measurements, backups, SMTP, production deploy approval.

## 8. Phase 13.1 verification

Executed browser tests in Chromium using HTML injected into an isolated page because direct local file navigation was blocked by the test environment. The HTML is self-contained and does not request remote data. Verified incorrect/correct demo login, theme, search/status filter, status update, note, CSV download, four heatmap modes, aggregate/individual and mobile device selection, nonempty canvas overlay, session linking, date range, settings, password change and logout/relogin. Six internal screens tested at 320, 390, 540, 768, 820, 1024, 1280, 1440 and 1920 px, no document horizontal overflow; zero JavaScript page errors observed. Responsive tests used reduced motion for stable screenshot comparisons. No backend, network/API, real consent, server-security, full integrated site, real analytics, physical-device or Safari tests performed. Production fonts were not available in local preview. The prototype remains a design review artifact, not deployable authentication or analytics software.
