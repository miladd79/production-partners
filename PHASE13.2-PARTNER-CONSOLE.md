# Partner Console — Phase 13.2 foundation

**Status:** real console foundation for local integration and QA, not production release. Based on `ed24d9a4e85781ef131b0082700441a7b19af58f` and Phase 13.1 architecture. The preview entry, demo credentials, synthetic data and demo JavaScript have been removed from the application. `/partner-console/` is the single real entry point; missing private configuration fails closed. No mode or preview flag is needed. Public landing assets and scroll engine are unchanged.

## Windows / Herd / Docker Desktop

From the repository root, start Docker Desktop and stop any old server listening on port 8001. Confirm PHP has `pdo_mysql`. Run in PowerShell:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\dev\console-local.ps1 -Action Setup
powershell -NoProfile -ExecutionPolicy Bypass -File .\dev\console-local.ps1 -Action Serve -Port 8001
```

Setup preserves the existing external database env file and volume, creates a separate random console key and external session directory, starts MariaDB via the Phase 13.1 compose, runs migrations and creates **one** administrator. The generated temporary password is printed once; keep it private. Do not copy it to Git or send it in chat. First login at `http://127.0.0.1:8001/partner-console/` requires changing it. Login again with the new password. Setup will refuse to create a second administrator or overwrite the existing one. If already bootstrapped use Serve. Use the same Windows account; protect external files and session directory with user-only ACLs. The script calls the real PHP binary rather than Herd's wrapper. If using another port, pass `-Port`.

Live settings: account, password rotation, active sessions, activity, persisted theme, database/runtime health. The other views explicitly say not connected until the next phases. The live shell uses the approved design stylesheet, original SVG logo and original login blueprint as standalone assets. It uses real server-rendered forms, simplified navigation and empty states, not a pixel-identical migration of unimplemented analytics screens. Historical Phase 13.2 scope: no visitor tracking, actual inquiries, or heatmap data was collected. See [Phase 13.3](PHASE13.3-INQUIRY-CRM.md) for the current real inquiry workflow and upgrade steps.

## Data and security

Six tables: `schema_migrations`, `admin_users`, `admin_sessions`, `admin_audit_logs`, `admin_login_attempts`, `settings`. The settings table is reserved for later system-wide preferences; per-admin theme persists on `admin_users`. UTC DB timestamps / Toronto display. Migration uses named lock, idempotent DDL, records completion only after success. PHP CLI installer only. Password hashing Argon2id when available, otherwise PHP default. Password policy 14–72 bytes; random 40-character temporary credential. CSRF on all POST actions, secure cookies under HTTPS, strict session ID mode, server-side session registry, session rotation at login, 30 min idle / 12 hour absolute timeout, all sessions revoked on password change. Login fixed-window limits: eight attempts per normalized username and 30 per network address per 15 min, with row locks; keyed digests, no raw IP stored in throttle table. Password and profile verification also rate limited. Audit stores actions, outcome and timestamps, no credential values. HTTP errors do not display DB secrets. The server does not trust forwarded TLS or IP headers. Direct PHP access to internal console files is rejected.

Run `powershell -NoProfile -ExecutionPolicy Bypass -File .\dev\console-local.ps1 -Action Prune` periodically in local environment (one-day login buckets, seven-day expired sessions, 90-day audit). Production retention and scheduled pruning need approval. Existing MariaDB volume retains original credentials; do not delete it to resolve a mismatch. Back up before migration on any non-disposable database.

## Verification

```powershell
php tests/console-core-test.php
```

The HTTP smoke test requires a **fresh disposable database/admin** and a running live server. It changes the temporary password. Keep both test passwords private. Set `PP_TEST_PASSWORD` in a separate local PowerShell window; optionally `PP_TEST_USERNAME`, `PP_TEST_NEW_PASSWORD` (14–72 bytes) and `PP_TEST_URL`. Then run `python tests/console-http-smoke.py`. Do not run against production or an existing admin account. Remove those environment variables after the test. The tests cover direct access, CSRF, first-login rotation, sign-in, settings, theme and sign-out. Additional manual integration checks: wrong credential, throttle, expiry, concurrent revocation, theme after restart, responsive layout, public landing regression. These DB/browser checks are required before approving this phase.

## Production blockers and route choices

Phase 14.3.7 adds `dev/production/public-routes.nginx.conf` for the TLS virtual host and a matching allowlist for the loopback Serve command. Point the virtual host root at the checkout, define the `pp_php` PHP-FPM upstream, include the routes inside the TLS server block, and verify that the FastCGI configuration exposes the trusted HTTPS state to PHP. Make this the only public route configuration for the site. Keep sessions, integration runtimes, environment files and backups outside the checkout and all public roots. For a different web server, apply the same explicit PHP entry points and static asset scope. See the [integration report](PHASE14.3.7-INTEGRATION-SECURITY-QA.md) for staging verification.

Live entry uses `/partner-console/` with server-side GET/POST actions and query-string views rather than adding separate rewrite-dependent routes at this phase. There are no separate admin JSON APIs yet. It does not expose a public install endpoint. Before production, verify TLS, hosting runtime, secret injection, PDO driver, protected writable session path outside repository and document root, DB permissions (separate migration and runtime users where possible), server request-size limits, deny access to dev/tests/private files, backup/restore, rate limit behavior under reverse proxies, cron, logging, privacy/retention, and browser/accessibility QA. Do not expose the console publicly until verified. Configure via private server environment: `PP_CONSOLE_KEY` (random >=32 chars), `PP_CONSOLE_SESSION_PATH`, `PP_DB_HOST`, `PP_DB_PORT`, `PP_DB_NAME`, `PP_DB_USER`, `PP_DB_PASSWORD`. Never commit credentials. Production access requires actual HTTPS (local HTTP only on PHP loopback server). Do not expose PHP built-in server.

## Phase 13.3.5 — settings workspace and sidebar appearance

Account settings no longer contains a password input. Display-name changes save with the authenticated, CSRF-protected session; username/email changes stage a five-minute confirmation bound to the current account snapshot and require the existing password and throttling before a write. Cancellation discards staged changes. The password-change flow still requires the current password and revokes sessions on success. No database migration. Appearance card removed; sun/moon controls beside Sign out persist the account theme using same-origin POST (AJAX enhancement; normal POST fallback returns to a validated current console page). Settings layout separates account, password, runtime health, sessions and audit. No changes to inquiry data or landing theme.
