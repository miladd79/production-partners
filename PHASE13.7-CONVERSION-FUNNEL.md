# Phase 13.7 — Conversion funnel

Phase 13.6 (individual heatmaps) is deferred: the aggregate heatmap and existing session records are sufficient for now. Phase 13.7 uses the existing analytics schema; there is no migration, new tracking identifier, session replay, or movement sampling increase.

## Metric contract
- Cohort: authorized sessions started in the selected 7/30/90-day rolling period, same scope and 90-day retention as session reporting. Optional device filter.
- Cumulative milestone set per session: session → inquiry reach → step2 (details) → step3 (review) → step4 (receipt) or server-only conversion. Later milestones imply earlier milestones; no claim of exact event sequence or abandonment. Historical polling can miss transitions; figures are observed, not complete coverage.
- Explicit state hook reuses the existing collector state event and deduplication map. No form field content or coordinates are recorded. Successful response sets step4; failed or invalid attempts never count as submission.
- Optional active consent token + existing page key travel with inquiry submission. After a newly committed CRM inquiry, server inserts one conversion event only if current consent, scope, policy, page-view evidence and active session match. No inquiry ID, receipt, request key, IP, email or other CRM identifier stored in Analytics. Repeat idempotent responses do not create a second conversion event. Missing consent, disabled/GPC, missing page evidence, expired session or analytics failure does not block CRM success. No retroactive identification.
- Server conversion event is not a public collector type, and participates in existing consent withdrawal/pruning via foreign keys and counters. It is not a separate permanent CRM link. It can be missing after transport/database failures; receipt-only observations distinguish that coverage. CRM totals count accepted submissions created in the date window, including those without analytics, and separately show spam/won; no dividing CRM totals by tracked sessions.
- Production automatic analytics remains subject to existing privacy approval; updated privacy notice describes counting successful submissions. Review policy before production deployment.

## UI
Existing sidebar Conversion funnel, responsive KPI cards, cumulative stage bars, largest observed transition gap, completion evidence, CRM outcomes, device and source breakdowns, automatic AJAX filters. No preview iframe or new sidebar item. No simulated production data.

## QA
Run php tests/funnel-core-test.php and node --test tests/funnel-integration.test.mjs. Locally submit a fresh inquiry with analytics enabled, verify server-confirmed count increments once; retry same idempotency key, test declined consent and GPC, test withdrawal, validation failure, no-data reports and period/device filters. Verify actual MariaDB query execution and production privacy review before deployment.

Verification: funnel.php SHA matched the local PHP 8.4 linted source. Twenty PHP fixture checks passed using a simulated PDO transaction and query results (consent, GPC, cap, missing page, rollback, calculations, filters). Five JS structural/collector checks passed; modified JS syntax checked. The committed PHP fixture test includes view rendering but has not been run against the full repository here. Real MariaDB, authenticated browser and submission/withdrawal integration remain local QA.

## Phase 13.7.1 — Inquiry demand
Adds three CRM distributions for the exact existing form options: services (Print, Fabrication, Installation, Not sure yet), project stage, target timeline. Same rolling period and device filter as CRM totals; excludes inquiries currently marked spam. No data collection, schema change, or migration. Historical saved inquiries are included. Percentages use distinct non-spam inquiries as denominator, including blank responses; multi-select service percentages may sum above 100%. A missing service selection is different from Not sure yet. Unknown legacy values are explicit. Single UNION ALL statement groups in MariaDB, returning only small option aggregates. No individual records or personal fields sent to the report. These are demand shares among submitted inquiries, not per-option conversion rates or analysis of unsubmitted selections. Run php tests/funnel-demand-test.php and php tests/funnel-core-test.php after pull.

Verification: exact Git blobs for demand helper, view, funnel.php and demand test passed PHP 8.4 lint. Seventeen demand checks passed with fixture CRM option constants, escaping helper and grouped rows; no actual database connection was available. Real MariaDB query execution, authenticated view integration and browser visual QA remain local verification.
