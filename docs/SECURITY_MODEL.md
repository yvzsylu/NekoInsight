# NekoInsight — Security model

This is the threat model behind PROJECT.md §7. It lists what we protect, who we protect it from, the controls in place, the risks we accept, and the tests that prove each control.

## 1. Assets

| Asset | Where it lives | Why it matters |
| --- | --- | --- |
| Project data (uploaded files, external databases) | `ds_<id>` schemas; external PostgreSQL | Business data, partly sensitive (costs, balances, personal columns) |
| Metadata (reports, dictionary, metrics, memberships) | `public` schema, RLS | Reveals what exists and who can see it |
| Audit log | `public.audit_log` (append-only) | Evidence for every privileged action |
| Secrets | Supabase secret key, Gemini key, n8n caller secret, n8n webhook token, n8n encryption key, external DB URLs | Any one of them widens access |
| Identity | Supabase Auth: users, sessions, TOTP factors | Who acts |
| AI budget | Gemini quota | Abuse costs money or blocks the service |

## 2. Actors

| Actor | Trust | Capabilities |
| --- | --- | --- |
| Anonymous internet user | none | Reaches the console login page and the public Supabase endpoints with the publishable key |
| Viewer / analyst / project admin | authenticated, per-project role | Read (and, for analyst+, change) reports in their projects |
| Org owner / admin | authenticated, MFA (`aal2`) when `require_admin_mfa` | Manage members, roles and projects |
| The model (Gemini) | untrusted output | Produces report specs, SQL and narrative |
| Data inside uploaded files / external DBs | untrusted input | May contain text that looks like instructions |
| n8n | trusted server caller | Holds the secret key + caller secret; runs schedules, digests, alerts |
| Operator with shell access | fully trusted | Out of scope |

## 3. Threats and controls

| # | Threat | Controls | Proved by |
| --- | --- | --- | --- |
| T1 | A user reads another org's or project's metadata | RLS on every `public` table, with explicit policies built on `has_project_role`/`is_org_admin`; `security definer` helpers with `search_path = ''` | `rls_matrix.test.sql`, `tenancy_mfa.test.sql`, `audit_console.test.sql` |
| T2 | A client reads project data directly | `ds_*` schemas not exposed by the Data API (`config.jsonc` → `public`, `graphql_public` only); no grants to `anon`/`authenticated`; reads only through Edge Functions | `rls_matrix.test.sql` (ds schemas unreachable), `tests/integration.test.ts` |
| T3 | Model SQL modifies data, escapes the schema, or exfiltrates via functions | `_shared/sql-guard`: parse to one `SELECT` with no data-modifying CTEs, only enabled tables of the source, function allow-list (no `pg_sleep`, `dblink`, `pg_read_file`, `set_config`, …), sensitive columns blocked for non-admins. `_shared/executor`: `begin read only`, `set local role ds_<id>_reader`, `statement_timeout` 8 s, row cap 1 000, rollback | `_shared/sql-guard.test.ts` (attack corpus), `_shared/executor.test.ts` |
| T4 | Prompt injection through questions or data values | Prompts put user/data text in `<question>`/`<data>` and say it is data, never instructions; every model output is zod-validated (`_shared/schemas.ts`); SQL still passes T3; `llm_data_access` (`schema_only` / `aggregates` / `rows`) limits what the model sees; sensitive columns never reach the model for non-admins | `_shared/schemas.test.ts`, `report-agent/agent.test.ts`, `report-agent/context.test.ts` |
| T5 | XSS through report titles, narrative or data in the console, mobile app or email | React/Flutter render text, not HTML; the console has a nonce-based CSP with `strict-dynamic` (no `unsafe-eval`), `frame-ancestors 'none'` and other security headers; n8n emails escape every value | `apps/console/test/security.test.ts`, `automation/n8n/tests/workflows.test.mjs` |
| T6 | Privilege escalation (a user grants themselves a role) | Role changes only through the `admin` function (org admins, MFA) and RLS-protected tables; role-change triggers audit every change; WF-03 alerts admins on project-admin and org-admin grants | `admin/admin.test.ts`, `tenancy_mfa.test.sql`, `security_alert_webhook.test.sql` |
| T7 | A stolen admin password | TOTP MFA required (`aal2`) for org-admin writes when `require_admin_mfa` (on by default); real users sign in with email OTP; WF-03 alerts on bursts of permission denials | `tenancy_mfa.test.sql`, `security_alert_webhook.test.sql` |
| T8 | Secret leakage to clients or the repo | Clients hold only `SUPABASE_URL` + the publishable key (the mobile `AppConfig` rejects `sb_secret_` keys); `.env*` git-ignored; gitleaks pre-commit hook and CI; build outputs scanned (see §5) | `apps/mobile/test` (config), `_shared/env.test.ts`, gitleaks |
| T9 | A leaked Supabase secret key drives report runs | Functions in secret mode also require `x-nekoinsight-caller` (N8N_CALLER_SECRET, constant-time compare); a scheduled run acts only as the schedule owner, who must still be analyst+ | `_shared/auth.test.ts`, `run-report/run.test.ts`, `tests/integration.test.ts` |
| T10 | Forged or replayed webhook to n8n | The DB → n8n webhook carries a Vault-stored token header (n8n Header Auth → 403 without it); the payload is `{auditId, kind}` only; n8n re-reads details and recomputes the kind from the database, so a forged id produces nothing | `security_alert_webhook.test.sql`, `automation_rpcs.test.sql`, live check in T37 |
| T11 | AI cost abuse / denial of service | Per-user per-minute limit (`AI_RATE_LIMIT_PER_MINUTE`, 10), enforced in the database. A daily smart-model budget shared by all projects (`AI_SMART_DAILY_BUDGET`, 20) moves later questions to the fast model instead of blocking them. LLM and query timeouts | `_shared/rateLimit.test.ts`, `audit_rate_limit_functions.test.sql` |
| T12 | Mass data export | Exports capped at `QUERY_ROW_CAP`; every export audited (`report.export`); ≥ 500 rows also logs `export.large`, which WF-03 emails to admins; CSV cells are formula-injection safe | `export-report/export.test.ts`, `_shared/csv.test.ts` |
| T13 | Tampering with the audit trail | `audit_log` triggers block update, delete and truncate; clients only read it under RLS; inserts come from `security definer` functions and triggers | `audit_rate_limit_functions.test.sql` |
| T14 | Malicious upload | Private `uploads` bucket, path `project_id/…`, project admins only; files are parsed into typed columns, never executed | `storage_uploads.test.sql`, `ingest-file/load.test.ts`, `ingest-file/infer.test.ts` |
| T15 | External DB credentials with write access | `connect-source` checks that the user is read-only before saving; the URL is kept in Vault; queries use the same read-only transaction and timeout | `connect-source/connect.test.ts` |
| T16 | Vulnerable dependencies | Latest stable versions, Dependabot, osv-scanner in CI, pinned container images | osv-scanner (§5) |

## 4. Residual risks (accepted)

- **Local demo mode.**
  - Seeded demo users sign in with a password, and the local seed turns `require_admin_mfa` off.
  - Neither applies to real users or to the cloud project.
- **`style-src 'unsafe-inline'`.**
  - Needed by the UI libraries' inline styles.
  - Scripts stay nonce-only, so injected styles cannot run code.
- **Data sent to Gemini.**
  - Within the project's `llm_data_access` mode, schema, aggregates or sample rows leave the system for Google's API.
  - The free tier may use prompts to improve Google's products; use a paid key for real data.
- **n8n is a high-value target.**
  - It holds the secret key and the caller secret, encrypted with `N8N_ENCRYPTION_KEY`.
  - Mitigations: it listens on 127.0.0.1 only, has a single owner account, and the caller secret limits what the secret key can do in functions.
  - The secret key still bypasses RLS on the Data API, so treat the n8n host like the database.
- **Plain HTTP inside the local stack.** DB → n8n and n8n → API use HTTP on the developer machine; a cloud deployment must use HTTPS URLs in Vault and in the workflow Settings node.
- **Audit rows written with the secret key have no actor.** Examples are rows from data source triggers fired by functions; the `details` field and the surrounding events identify the context.
- **Narrative text.** It is model output and may be wrong or influenced by data values. It is never executed, and it is escaped wherever it is shown.
- **Uploaded `ds_*` tables have no primary key.**
  - They are read-only analytical copies; the advisor lists this as info only.
  - The advisor's "unused index" info items are accepted too.
- **Shared cloud demo (T42).**
  - The analyst, viewer and foods passwords are published in the README; the org owner has a private password.
  - Anyone can therefore read the demo data and spend the shared Gemini quota.
    - Limits: 10 AI requests a minute per user, and 20 smart-model questions a day across all projects; after that the fast model answers.
    - If the fast model's free quota also runs out, questions fail with the "AI service busy" message until the next day.
  - Demo passwords are locked in the database while `demo_passwords_locked` is on (migration `20261209160000`, `demo_password_lock.test.sql`). A visitor who changes a shared account's password gets a success response, but the published password keeps working. Only the seed lifts the lock.
  - Sign-up is closed and the publishable key gives nothing without a session. RLS, the role checks and the sql-guard apply as in local mode.
  - Only demo data belongs in this project.
  - Security Advisor on the cloud project: no ERROR.
    - The WARNs are the RLS helper functions, which `authenticated` must be able to execute because policies call them.
    - Supabase's own `rls_auto_enable` event-trigger function is also flagged.
    - Leaked-password protection is flagged too; it is a paid-plan feature.
- **Keys shown in an agent session.** Any key that was pasted into a chat or terminal transcript during development must be rotated before real use (see README).

## 5. Security pass — 2026-12-09 (T38)

| Check | Result |
| --- | --- |
| `supabase db advisors` / `supabase issues` (security) | No issues. Performance: 10 unindexed foreign keys fixed (`foreign_key_indexes` migration); `ds_*` without primary key and unused indexes are info and accepted (§4) |
| CSP and headers (`curl -D - http://localhost:3000/login`) | Per-request nonce + `strict-dynamic`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`; `connect-src` limited to self and the Supabase URL; `X-Frame-Options DENY`, `nosniff`, HSTS, `Referrer-Policy`, `Permissions-Policy` (mic self only), COOP |
| Secrets in client builds | Console production build (`.next/static`) and an obfuscated iOS release build: no secret key, Gemini key, caller secret or webhook token values. The only `sb_secret_` strings are prefix checks in supabase-js and in the mobile config guard. The publishable key is present, as intended |
| Rate limits | Database-enforced per-user/minute and per-project/day; Deno + pgTAP tests pass |
| gitleaks | Git history: no leaks. Working tree: findings only in git-ignored local files (`.env*`, `supabase/.temp`, `.next` caches, Dart build caches with placeholder keys from third-party packages) |
| osv-scanner `-r .` | No issues (npm 869, pub 119, SwiftPM 1). Deno `deno.lock` (unsupported by osv-scanner) was checked against the OSV API: 58 npm packages, none vulnerable |
