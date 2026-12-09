# TASKS.md — NekoInsight build plan

Legend: `[ ]` open · `[x]` done · `[!]` blocked (reason written under the task)

- **Part A** — manual steps for the human, **before** starting the agent.
- **Part B** — tasks the agent executes in order, autonomously.
- **Part C** — manual steps for the human, **during or after** the agent run.

---

## How to start the agent

After every Part A item is checked, open a terminal in the repo root and run `claude`. Then send:

```text
Read AGENTS.md, docs/PROJECT.md and TASKS.md.
Execute Part B tasks in order, following the work loop in AGENTS.md.
Do not stop to ask for confirmation between tasks.
If a task is blocked by a manual step, mark it [!] and continue with the next independent task.
When nothing is left, print the final summary.
```

If the session ends or the context fills up, start a new session and send the same message; the agent continues from the first open task.

---

## Part A — Manual setup (human, before the agent)

- [x] **M01 — Toolchain installed and checked**
  ```bash
  brew install node supabase/tap/supabase gh pre-commit gitleaks osv-scanner deno
  brew install --cask docker   # skip if Docker Desktop is already installed
  flutter --version            # Flutter stable must be installed
  xcodebuild -version          # Xcode + an iOS simulator (or Android Studio + emulator)
  node --version && deno --version && supabase --version && docker --version
  ```
  Docker Desktop → Settings → Resources: give it at least 6 GB memory.

- [x] **M02 — Claude Code installed and signed in**
  Install Claude Code by following https://code.claude.com/docs, then run `claude` once and sign in.

- [x] **M03 — Repository created**
  ```bash
  mkdir nekoinsight && cd nekoinsight
  git init -b main
  # copy AGENTS.md, CLAUDE.md, TASKS.md and docs/PROJECT.md into this folder
  printf ".env\n.env.local\n.env.*.local\n**/.env\n!**/.env.example\n" > .gitignore
  git add -A && git commit -m "docs: project brief, agent instructions and tasks"
  gh repo create nekoinsight --public --source=. --remote=origin --push
  ```
  The repository must be **public** so the OpenSSF Scorecard Action runs for free.

- [x] **M04 — Gemini API key and model IDs**
  1. Create an API key in Google AI Studio.
  2. Open https://ai.google.dev/gemini-api/docs/models and pick two current stable models: a stronger one (planning SQL) and a fast one (narration). Write down their exact IDs.
  3. Create `.env.local` in the repo root (git-ignored):
     ```bash
     cat > .env.local <<EOF
     GEMINI_API_KEY=paste-your-key
     GEMINI_MODEL_SMART=paste-model-id
     GEMINI_MODEL_FAST=paste-model-id
     LLM_PROVIDER=gemini
     DEMO_PASSWORD=choose-a-demo-password
     N8N_WEBHOOK_TOKEN=$(openssl rand -hex 32)
     N8N_CALLER_SECRET=$(openssl rand -hex 32)
     N8N_ENCRYPTION_KEY=$(openssl rand -hex 32)
     EOF
     ```
     The `$(...)` parts generate random secrets when you run the command. Check with `cat .env.local` that they are filled.
  4. Quick test (should print a JSON response, not an error):
     ```bash
     source .env.local && curl -s "https://generativelanguage.googleapis.com/v1beta/models?key=$GEMINI_API_KEY" | head -c 400
     ```

- [x] **M05 — 21st.dev MCP for Claude Code**
  1. Get an API key at https://21st.dev/mcp.
  2. In the repo root: `npx @21st-dev/cli@latest init --client claude` and follow the prompts.
  3. Start `claude`, run `/mcp`, confirm the 21st server is listed, then exit.

- [x] **M06 — Docker running**
  Start Docker Desktop and keep it running during the whole agent session.

- [x] **M07 — Mobile target ready**
  Open an iOS simulator (`open -a Simulator`) or start an Android emulator. `flutter devices` must list it.

Part A done: 2026-12-09 — repo https://github.com/yvzsylu/NekoInsight; Gemini free tier (SMART `gemini-3.8-flash`, FAST `gemini-3.5-flash-lite`, structured output verified); 21st MCP available through the claude.ai connector; Docker 8 GB; this Xcode has no Simulator GUI, so the iPhone 17 simulator is booted headless with `xcrun simctl boot` (Flutter lists it). `.env.local` also holds `N8N_OWNER_EMAIL`, `N8N_OWNER_FIRST_NAME`, `N8N_OWNER_LAST_NAME`, `N8N_OWNER_PASSWORD_HASH` (bcrypt, single-quoted; escape `$` as `$$` when writing it to a docker compose env file).

---

## Part B — Agent tasks

### Phase 0 — Foundation

- [x] **T01 — Monorepo scaffold**
  Depends on: —
  Do:
  - Create the folder layout from PROJECT.md §4 (empty folders get a `.gitkeep`).
  - Root `package.json` with npm workspaces (`apps/console`, `tools/*`, `evals`), `.editorconfig`, `.nvmrc`, MIT `LICENSE`, `SECURITY.md` (how to report a vulnerability), short `README.md` stub.
  - Extend `.gitignore` (node_modules, .next, build, .dart_tool, coverage, `supabase/.temp`, `supabase/functions/.env`, `automation/n8n/.env`, `*.jks`, `*.keystore`).
  - `.env.example` files documenting every variable (no values): root, `supabase/functions/.env.example`, `apps/console/.env.example`, `automation/n8n/.env.example`.
  - `Makefile` with targets `up`, `down`, `reset`, `seed`, `test`, `eval`, `lint`, `env` (the `env` target copies values from `.env.local` into `supabase/functions/.env` and `automation/n8n/.env`).
  Verify:
  - `make env` creates both env files without printing secrets.
  - `git status` shows no env file staged; `gitleaks detect --source . --no-banner` passes.
  Done: 2026-12-09 — layout, npm workspaces, Makefile (`make help` lists targets; functions run in the background from `make up`), `scripts/sync-env.sh` (prints key names only, files mode 600, keeps quoted bcrypt hash literal). `gitleaks dir` flags only the three git-ignored env files.

- [x] **T02 — Repo health baseline**
  Depends on: T01
  Do:
  - `.pre-commit-config.yaml` with gitleaks; run `pre-commit install`.
  - `.github/dependabot.yml` for `npm` (root), `pub` (`apps/mobile`), `github-actions`.
  - `.github/workflows/scorecard.yml` using `ossf/scorecard-action` (publish results, upload SARIF). Pin every action to a full commit SHA (look up the current release SHAs).
  - `.github/workflows/ci.yml` skeleton with `permissions: contents: read` and jobs that will be filled later (`secrets` with gitleaks, `deps` with OSV-Scanner).
  - `.github/pull_request_template.md`, `.github/CODEOWNERS`.
  Verify:
  - `pre-commit run --all-files` passes.
  - Workflow YAML is valid (`npx --yes @action-validator/cli .github/workflows/ci.yml` or equivalent).
  Done: 2026-12-09 — pre-commit (pre-commit-hooks v6.0.0 + `gitleaks-system`, `pass_filenames: false`) passes on all files. All actions are pinned to commit SHAs. `ci.yml` validates (exit 0). action-validator rejects only `cache-mode` in `scorecard.yml` (a GitHub Actions key added Sept 2026; the Scorecard README says older linters do not know it). The file minus that key validates, and GitHub accepted the real file: CI and Scorecard runs are green on every push since `db34ce2`. Dependabot `pub` fails until `apps/mobile/pubspec.yaml` exists (T32).

### Phase 1 — Database

- [x] **T03 — Supabase init and config**
  Depends on: T01, M06
  Do:
  - `supabase init`; configure `supabase/config.toml`: auth email OTP enabled, MFA TOTP enabled, `report_runs` will be on Realtime, functions `run-report` and `admin` callable with secret key (`verify_jwt = false` only where the function does its own secret check — document why in a comment).
  - Confirm the Data API exposed schemas are only `public` and `graphql_public` (no `ds_*`).
  - `supabase start` and record URLs/keys handling in README (never commit keys).
  Verify:
  - `supabase start` succeeds; `supabase status` prints a publishable key and a secret key.
  Done: 2026-12-09 — Supabase CLI 3.5 writes `supabase/config.jsonc` (not config.toml). Sign-up off, TOTP MFA on, OTP expiry 10 min, `auto_expose_new_tables: false` (migrations must GRANT explicitly). Per the current docs, user-facing functions keep `verify_jwt` on and also check the caller with `@supabase/server`; only `run-report` turns it off (n8n sends the secret key on `apikey`). Functions are `enabled: false` until implemented (start fails on a missing index.ts). Verified that PostgREST rejects `ds_test` (only public, graphql_public). Note for T42: the config comment says MFA needs the Pro plan on cloud; check TOTP on Free. The CLI suggests an experimental local stack; not adopted.

- [x] **T04 — Migration: tenancy and permissions**
  Depends on: T03
  Do (PROJECT.md §2, §5):
  - Enums `org_role`, `project_role`, `llm_data_access`.
  - Tables `organizations`, `profiles`, `projects`, `project_members`.
  - Helper functions (security definer, empty search_path): `current_org_id()`, `is_org_admin()`, `project_role(project_id)`, `has_project_role(project_id, min_role)` with order viewer < analyst < project_admin; org owners/admins count as project_admin everywhere in their org.
  - RLS policies: users see their org, projects they belong to (or all if org admin), memberships of those projects. Writes only through the `admin` function or org admins.
  - Restrictive `aal2` policy for org-admin-only writes (MFA), following the Supabase MFA guide. Make it switchable through an `app_settings` row `require_admin_mfa` (default `true`); the local demo seed sets it to `false` and README explains how to turn it on. Tests cover both states.
  Verify:
  - `supabase db reset` succeeds.
  - `supabase db lint` (or Studio Advisors → Security) shows no ERROR level issues.
  Done: 2026-12-09 — enums (project_role ordered for `>=`), 4 tables + `app_settings`, helpers incl. `admin_mfa_satisfied()`, explicit column-level GRANTs (users can only change `full_name`; role changes go through the admin function), restrictive aal2 policies. `projects.short_id` (12 hex) names the future `ds_<short_id>` schema. `db lint` and `db advisors` clean; pgTAP `tenancy_mfa.test.sql` 8/8 covers both MFA states. psql is not installed on the host; use `docker exec supabase_db_nekoinsight psql -U postgres`.

- [x] **T05 — Migration: data sources and dictionary**
  Depends on: T04
  Do: tables `data_sources`, `dataset_tables`, `dataset_columns`, `metrics`, `verified_queries` with RLS (read: any project member; write: project_admin). Private storage bucket `uploads` with policies: path prefix is `project_id`, upload/read only for project admins.
  Verify: `supabase db reset` succeeds; lint clean.
  Done: 2026-12-09 — plus `starter_questions` (profiling output for the Ask screen) and profiling stats on columns (`null_ratio`, `distinct_count`, `ai_suggested_sensitive`). Sensitive column rows (with sample values) are hidden from non-admins by RLS. Structure rows are written only with the secret key; admins get column-level UPDATE on descriptions, flags and approval. `uploads` bucket: 50 MB, CSV/text MIME types, path `<project_id>/…` parsed safely by `storage_path_project_id()`. Reset, lint and advisors clean.

- [x] **T06 — Migration: reports**
  Depends on: T04
  Do: `reports`, `report_versions`, `report_runs`, `report_schedules`, `report_feedback` with RLS (read: project members; create/refine: analyst+; schedules: owner only; viewers read saved reports only). Add `report_runs` to the `supabase_realtime` publication.
  Verify: `supabase db reset` succeeds; lint clean.
  Done: 2026-12-09 — `can_read_report()` (saved: any member; drafts: owner analyst+ and project admins) drives reports/versions/runs RLS and Realtime. Runs are written only by functions. Schedules compute `next_run_at` in a trigger via `schedule_next_run()` (checked: weekly Mon 08:30 Istanbul after Wed 2026-12-09 → 2026-12-14 05:30 UTC). Reset, lint and advisors clean.

- [x] **T07 — Migration: audit log and rate limits**
  Depends on: T04
  Do:
  - `audit_log` (append-only): revoke update/delete from everyone; trigger raising an exception on update/delete; insert only through `log_event(action, entity, entity_id, project_id, details)` (security definer) and from triggers.
  - Triggers that audit changes on `profiles.org_role`, `project_members`, `data_sources`, `dataset_columns.is_sensitive`, `report_schedules`.
  - `ai_usage` + `check_rate_limit(user_id, per_minute)` function.
  - RLS: org admins read all audit rows of their org; project admins read their project's rows; users read their own rows.
  Verify: `supabase db reset` succeeds; lint clean.
  Done: 2026-12-09 — append-only by trigger (update/delete/truncate) and revoked privileges, also for service_role. `log_event` is executable by service_role only (clients cannot forge events that would trigger WF-03 alerts). Triggers write before/after values with the actor. `check_rate_limit(user, per_minute, project?, project_daily_cap?)` (service_role only) counts per minute and enforces an optional per-project daily cap (Istanbul day); rejected calls are not counted. Smoke-tested in a rolled-back transaction; pgTAP coverage follows in T09. Reset, lint and advisors clean.

- [x] **T08 — Migration: project data schemas and reader roles**
  Depends on: T05
  Do:
  - Function `provision_project_schema(project_id)` → creates schema `ds_<short_id>` and NOLOGIN role `ds_<short_id>_reader` with `USAGE` on the schema and default `SELECT` privileges on its tables; revokes everything from `public`, `anon`, `authenticated`.
  - Grant the role used by Edge Function DB connections the right to `set role` to reader roles (and nothing more on `ds_*`).
  - Call it automatically when a project is created (trigger).
  Verify: `supabase db reset` succeeds; manual SQL check that `authenticated` cannot select from a `ds_*` table.
  Done: 2026-12-09 — `provision_project_schema()` (idempotent) runs from an after-insert trigger on projects. `postgres` (the Edge Function DB user, non-superuser with CREATEROLE) gets `SET` on each reader role with `INHERIT FALSE`. Deleting a project drops its schema and role. Checked manually: authenticated/anon get `permission denied for schema`; the reader reads its table but cannot insert or read `public.projects`. Note: reader roles still have PUBLIC defaults (e.g. pg_catalog, functions executable by PUBLIC); the SQL guard is the control there. Lint and advisors clean.

- [x] **T09 — pgTAP tests for the database**
  Depends on: T04, T05, T06, T07, T08
  Do: tests in `supabase/tests/` covering: org isolation; project isolation (member of A cannot read B); role matrix (viewer cannot insert report versions; analyst can); audit log cannot be updated or deleted; `authenticated` cannot read `ds_*`; rate limit function; security definer functions have empty search_path.
  Verify: `supabase test db` all green.
  Done: 2026-12-09 — 40 tests in 3 files, all green: org/project isolation, viewer/analyst/admin matrix, saved vs draft visibility, sensitive columns, ds_* unreachable for anon/authenticated, reader role scope (checked with has_*_privilege: the reader cannot even use the `extensions` schema), audit immutability (update/delete/truncate), clients cannot call log_event/check_rate_limit, rate limit and daily cap, every public security definer function has `search_path=""` and no anon EXECUTE.

### Phase 2 — Demo data

- [x] **T10 — Deterministic dataset generator**
  Depends on: T01
  Do: `tools/datagen` (TypeScript, seeded PRNG) generating CSVs into `datasets/neko_parts/` and `datasets/fresh_foods/` exactly as described in PROJECT.md §9, including every planted insight. `datasets/README.md` lists tables, columns, row counts and each planted insight with the question that reveals it. Column names in English snake_case; city, brand and product names realistic Turkish.
  Verify:
  - `npm run datagen` produces identical files on two runs (compare checksums).
  - A small script asserts each planted insight is present in the generated data.
  Done: 2026-12-09 — `tools/datagen` (TS run natively by Node 26, strict tsc 7 typecheck, 8 node:test tests). Neko Parts has 24 months (2024-12…2026-11) instead of 12 so the demo's winter-over-winter battery question works (~49.5k order lines, plus stock on the 1st/15th, returns, lost demand, balances). Fresh Foods has 12 months (~31k sales, ~5k waste). Prices are fixed list prices; line quantities follow an order value so noise does not hide insights. `npm run datagen:check` recomputes all 8 insights from the CSVs (8/8 PASS); two runs give identical SHA-256 for all 12 files. CSVs are git-ignored (deterministic, >2 MB); `datasets/README.md` is generated with exact row counts.

- [x] **T11 — Seed: org, projects, demo users**
  Depends on: T09
  Do:
  - `supabase/seed.sql`: organization "Neko Demo", projects "Neko Parts" and "Fresh Foods".
  - `tools/seed/users.ts`: creates the four demo users from PROJECT.md §9 with `DEMO_PASSWORD` through the Auth admin API (secret key from `supabase status`), creates profiles and memberships.
  - `make seed` runs it (idempotent).
  Verify: `make reset && make seed` twice without errors; signing in as each user via the Auth API returns a session.
  Done: 2026-12-09 — `seed.sql` uses fixed ids (projects → `ds_a1b2c3d40001` / `ds_a1b2c3d40002`) and sets `require_admin_mfa=false`. `tools/seed` (supabase-js 2.120 with the secret key) creates or resets the users, upserts profiles and memberships, and audits `seed.demo_users`. `scripts/with-local-env.sh` injects `.env.local` plus URL/keys from `supabase status` without printing them. `make seed` = datagen + seed + `seed:verify` (signs in with the publishable key and lists visible projects: foods sees only Fresh Foods). Two reset+seed rounds plus a re-seed all passed.

### Phase 3 — Edge Functions

- [x] **T12 — Shared core**
  Depends on: T09
  Do: `supabase/functions/_shared/`: `env.ts` (typed, fails fast), `auth.ts` (user and secret modes using the current Supabase Edge Functions auth pattern), `permissions.ts` (`requireProjectRole`), `errors.ts` (safe error responses, details only in logs), `cors.ts` (console origin only), `audit.ts` (`logEvent`), `rateLimit.ts`, `schemas.ts` (zod: `ReportSpec` and every request/response body, `.strict()`).
  Verify: `deno check` and `deno test` for `_shared` pass.
  Done: 2026-12-09 — `_shared/{deps,env,auth,permissions,errors,cors,request,audit,rateLimit,schemas}.ts`. Dependencies are pinned once in `deps.ts` via `npm:` specifiers (zod 4.6.7, supabase-js 2.120.0, @supabase/server 1.10.0), so no import map is needed for serve/deploy/test. `handle()` wraps `withSupabase` (JWT or secret key) with console-only CORS and safe errors; secret callers must also send `x-nekoinsight-caller: N8N_CALLER_SECRET` (constant-time compare). New migration `project_role_for(user, project)` (service_role only) so permission checks also work when acting for a schedule owner; denials are audited as `permission.denied`. 27 Deno tests, lint and check clean. Root npm workspaces now list only existing packages (Deno reads the root package.json); `apps/console` and `evals` return in T24/T25. The MFA pgTAP test now sets `require_admin_mfa` explicitly because the seed turns it off.

- [x] **T13 — LLM provider layer**
  Depends on: T12, M04
  Do: `_shared/llm/`: `LlmProvider` interface (`generateJson(schema, system, messages, model)`), `GeminiProvider` using the official `@google/genai` SDK with structured JSON output (check the current docs for the exact config field names), retries with backoff, timeout, token and latency capture; `MockProvider` returning fixture responses keyed by prompt hash; selection by `LLM_PROVIDER`.
  Verify: unit tests with `MockProvider`; one live smoke test that runs only when `GEMINI_API_KEY` is set (`deno task test:live`).
  Done: 2026-12-09 — `_shared/llm/{types,gemini,mock,json-schema,parse,retry,index}.ts`. Gemini via `@google/genai` 3.7.0 (3.8.0 was blocked by Deno's 24 h minimum-dependency-age policy) with `responseMimeType: application/json` + `responseJsonSchema` generated from zod. Bounds (minItems, format, min/max, pattern) are stripped from the model-facing schema because Gemini rejected the ReportSpec schema with "too many states"; zod still enforces them and invalid output gets a correction turn. Own retry with capped full-jitter backoff on 408/429/5xx/timeout (SDK retries off), `LLM_TIMEOUT_MS` (default 90 s), optional `thinking: 'low'`, and token/latency capture. MockProvider uses fixtures keyed by `name:sha256(fixtureKey or prompt)` plus per-task responders. 13 unit tests; the live smoke test passed (fast 0.6 s; smart ReportSpec 36 s on the first attempt). Free-tier note: the smart model sometimes returns 503 "high demand" and default thinking took about 62 s, so T19 must keep the total run under the Edge Function wall-clock limit.

- [x] **T14 — SQL guard**
  Depends on: T12
  Do: `_shared/sql-guard.ts` implementing PROJECT.md §7.2 rules 1–4 using a real PostgreSQL parser for Deno/npm (evaluate options, pick one that parses CTEs, window functions and `FILTER`; document the choice). Row cap injection.
  Tests: an attack corpus of at least 30 cases (multiple statements, DML/DDL, data-modifying CTE, `pg_sleep`, `dblink`, `pg_read_file`, system catalogs, other schemas, comments hiding a second statement, `set_config`, sensitive column for non-admin, unicode tricks) plus 20 valid analytical queries that must pass.
  Verify: `deno test supabase/functions/_shared/sql-guard.test.ts` green.
  Done: 2026-12-09 — `_shared/sql-guard.ts` on `libpg-query` 18.3.0, the real PostgreSQL 18 parser compiled to WASM. Pure-JS parsers were rejected because their grammar differs from the server's. The choice is documented in the module header, and the parser was verified inside the local Edge Runtime. Node types, functions, cast types and SQL value functions are all allow-listed, so the guard fails closed. CTE scoping mirrors Postgres: non-recursive CTEs see only earlier siblings, which blocks shadowing tricks such as `pg_authid`. Relations must be enabled dataset tables, optionally qualified with the project schema. Non-admins are blocked from sensitive columns, from `*` over tables that have them, and from whole-row references. The statement is sliced by UTF-8 byte offsets and wrapped as `select * from (\n…\n) as nekoinsight_q limit cap+1`. 84 tests: 59 attacks, 22 valid queries and 3 behavior checks.

- [x] **T15 — Query executor**
  Depends on: T08, T14
  Do: `_shared/executor.ts`: internal mode connects with `SUPABASE_DB_URL`, opens a read-only transaction, `set local role ds_<id>_reader`, `set local statement_timeout`, `set local search_path`, runs the guarded SQL, always rolls back; returns columns, rows (capped), row count, duration. External mode: same against an external PostgreSQL URL loaded from Vault. Parallel execution helper for blocks.
  Verify: integration test against the local DB: a valid query returns rows; a write attempt fails even if it bypassed the guard; a slow query times out.
  Done: 2026-12-09 — `_shared/executor.ts` on `postgres` 4.2.0 (4.3.0 is under Deno's 24 h age limit). Each query runs in `begin read only` with `set local role ds_<id>_reader`, `statement_timeout`, `idle_in_transaction_session_timeout` and `search_path`, and the transaction is always rolled back via a sentinel. The guarded SQL is sent with `simple: false`, so the server rejects multi-statement strings (42601), a second barrier behind the guard. Bigint and numeric values become numbers and dates become `YYYY-MM-DD`. Errors become `QueryError` with a repair-safe message (timeouts as 57014). Also added external mode with a Vault-loaded URL and per-call pool, and `runAll` with bounded concurrency in input order. 4 tests with 7 integration steps all pass: typed rows, cap truncation, write and DDL rejected (25006), two statements rejected, cross-schema access denied, no settings leak, timeout after 0.5 s. `make test-functions` now runs with the local env, so the integration tests run there.

- [x] **T16 — `ingest-file` and demo dataset load**
  Depends on: T15, T10, T11
  Do: function `ingest-file` (project_admin only): reads a CSV from Storage, infers column types, creates a table in the project schema, bulk loads rows, fills `dataset_tables`/`dataset_columns`, audits. `make seed` uploads and ingests both demo datasets into their projects.
  Verify: after `make reset && make seed`, both projects have their tables with correct row counts.
  Done: 2026-12-09 — `ingest-file` (project_admin only, path must be inside the project folder) downloads from the private `uploads` bucket. `_shared/csv.ts` parses RFC 4180 CSV and detects `;` files as exported by Turkish Excel. `infer.ts` builds snake_case identifiers (transliterating Turkish characters, suffixing reserved words, prefixing `pg_`) and infers types: boolean, integer, bigint, numeric (including comma decimals), date, timestamptz, text. Leading-zero codes stay text. `load.ts` creates the table and loads it in one transaction through `jsonb_populate_recordset($1::text::jsonb)` in 5k-row batches, so Postgres casts every value and a bad value rolls back the whole file. It fills `dataset_tables`/`dataset_columns` with null ratios, sets the source status and audits `data_source.ingest`. `make seed` uploads every CSV and ingests it through the function as the demo owner with `replace: true` (idempotent); `seed:verify` checks CSV rows = dictionary row_count = table rows. Result: 11/11 tables OK (Neko Parts 7, Fresh Foods 4; for example order_lines 49,551 and sales 31,285); seed takes about 4 s. Checked by hand: analyst 403 (audited `permission.denied`), invalid JWT 401, path traversal 400. `make up` now prints only URLs.

- [x] **T17 — `connect-source` (external PostgreSQL)**
  Depends on: T15
  Do: project_admin provides a connection URL; the function verifies the user cannot write (attempt in a rolled-back transaction must fail, or check privileges), stores the URL in Vault, creates the `data_sources` row, lists tables into the dictionary, audits. Never returns the URL back to clients.
  Verify: integration test using a local read-only role on the Supabase DB as the "external" database; a read-write URL is rejected.
  Done: 2026-12-09 — `connect-source` (project_admin only). `inspect.ts` rejects superuser, CREATEROLE, CREATEDB and BYPASSRLS roles. It also rejects any INSERT/UPDATE/DELETE/TRUNCATE on a table or view in the schema, and CREATE on the schema or database. It then attempts a real CREATE TABLE inside a transaction that is always rolled back. It lists readable tables and views with planner row estimates and columns. `store.ts` writes the Vault secret (`data_source_<id>`), the `data_sources` row and the dictionary in one transaction. The URL is never returned, and driver errors are answered generically (only the error code is logged). Integration test with 7 steps: read-only user accepted, read-write and CREATE users rejected, owner role rejected, missing schema reported, Vault round-trip, and a guarded query executed via `executeExternal`. Checked by hand over HTTP: read-write 400 with reasons (audited `data_source.connect_rejected`), read-only 200, duplicate 409, no secret in any body. Note: inside the local edge runtime the DB host is `db`; underscored container names fail DNS with ENOTFOUND.

- [x] **T18 — `profile-source` (AI data dictionary)**
  Depends on: T13, T16
  Do: PROJECT.md §6.4. Stats from SQL; descriptions, semantic types, sensitive-column suggestions, metric suggestions and 10 starter questions from the fast model (structured output). Saved as drafts (`approved = false`). `make seed` runs profiling and auto-approves for demo projects only.
  Verify: with `LLM_PROVIDER=mock` the function stores a complete dictionary; with Gemini (if key present) the demo dictionaries look sensible (spot-check 5 columns, write the result in the task note).
  Done: 2026-12-09 — `profile-source` (project_admin, rate-limited). Stats come from SQL in a read-only transaction (reader role for uploads, Vault URL for external): row count, null ratio, distinct count, min/max and top-5 values. Least data to the model: `schema_only` sends no values, and columns that are already sensitive or look personal (name patterns, plus e-mail/IBAN/10–13 digit value shapes) send only format-masked samples (`0599 999 99 99`). The fast model with `thinking: low` returns a strict zod `DictionaryDraft`, and `<data>` is marked as data, not instructions. The mock provider derives a deterministic dictionary from names and stats. The save runs in one transaction: AI descriptions, semantic types, masked samples, sensitive = existing OR AI OR local (safe default), AI metrics (`approved = false`, metrics using sensitive columns are dropped), 10 starter questions, and the audit entry `data_source.profile` with model, tokens and latency. LLM failures now answer 503 `upstream_unavailable`. datagen writes `datasets/<slug>/dictionary.json` (curated descriptions, sensitive flags, insight questions). `make seed` profiles both demo sources and then approves them with the curated dictionary (demo projects only). Mock run: 79/79 columns complete, tables approved, 10 questions per project. Gemini run (`gemini-3.5-flash-lite`, 7.2 s / 6.2k tokens for Neko Parts, 4.0 s / 3.9k for Fresh Foods). Spot check: `dealers.contact_phone` text, sensitive, "İletişim telefon numarası"; `dealers.tax_number` id, sensitive, "Vergi numarası"; `products.unit_cost` money, sensitive, "Birim maliyet"; `order_lines.net_amount` money, "Net satış tutarı"; `order_lines.order_date` date, "Sipariş tarihi"; `dealers.region` and `lost_demand.reason` category. The AI's sensitive suggestions match the curated set on 78/79 columns; the only extra is `waste.cost_amount`, a defensible call that the seed clears. Metrics look right, e.g. `sum(order_lines.net_amount)` and `sum(dealer_balances.overdue_amount)`. Fixed during the task: an ISO date matched the phone pattern, so the check now counts digits.

- [x] **T19 — `report-agent`: create**
  Depends on: T13, T15, T18
  Do: PROJECT.md §6.2 end to end: context building, plan, clarification path, guard, parallel execution, self-repair (≤2 per block), narration per `llm_data_access` mode, suggestions, persistence, audit, live `steps` updates on `report_runs`. Response returns the report id, version and run id immediately after persistence; clients follow progress through Realtime.
  Verify:
  - Deno tests with `MockProvider`: happy path, clarification, repair success, repair exhausted, viewer forbidden, sensitive column hidden for analyst.
  - Live check (if key present): three questions from `datasets/README.md` produce valid reports; note them in the task.
  Done: 2026-12-09 — `report-agent` create flow.
  - Request path: authenticate, require analyst, rate limit, load context (approved and enabled tables only; sensitive columns removed for non-admins; samples and value ranges hidden in `schema_only`). Report, version 1 and the run are persisted in one transaction, the response is `202 {reportId, version, runId}`, and the pipeline continues via `EdgeRuntime.waitUntil`.
  - Pipeline: smart-model plan (strict `PlannedSpec` or a clarification), guard, parallel execution, result-shape checks (kpi = 1 row, required aliases present) and up to 2 smart-model repairs per block (`thinking: low`); only DB errors are repaired. Fast-model narration and suggestions are limited by `llm_data_access` (0/50/200 rows); a narration failure does not fail the run.
  - Persistence and progress: `report_runs.steps` is updated at every stage for Realtime. Finishing writes spec, result, rows read, duration and tokens in one transaction. Audit: `report.create` plus one `query.execute` per block. Safe failure messages; 503 mapping for LLM errors.
  - Gemini 429s now honour the server's `retryDelay` (cap 30 s, floor 5 s). New migration: `dataset_columns.min_value/max_value`, filled by profile-source, so relative periods map onto the data range.
  - Tests: 6 Deno tests on the seeded DB with MockProvider (happy path, clarification, repair of a typo and of a wrong alias, repair exhausted, viewer forbidden, sensitive column hidden and guard-blocked for an analyst). Mock mode has a generic heuristic plan.
  - Live check (gemini-3.8-flash plan + gemini-3.5-flash-lite narrate, as analyst@demo.local): every report was valid with 4 blocks and 0 repairs.
    - "Kışın akü satışları geçen yıla göre nasıl?" → winter 2025/26 vs 2024/25 akü net sales 4.27M vs 3.38M TL (+26%), units 1006 vs 798; 82 s.
    - "Son üç ayda satışı en çok düşen 10 bayi…" → İzmir dealers on top (Öztürk Oto −34.6%, Turan −32.5%) plus a category breakdown; 77 s.
    - "Kredi limitine en çok yaklaşan bayiler hangileri?" → Arslan Oto 97% and Doğan 94% utilisation (the planted dealers); 48 s.
    - "Mart ayında hangi ürün gruplarında stok yüzünden satış kaçırdık?" → 2,489 units lost, filters lead (oil filter 1,132); 102 s.
  - Known limit: the first attempt at three concurrent creates hit a free-tier 429 on one of them; the retry fix above handles this. Plan latency of 40–100 s is dominated by free-tier thinking time.

- [x] **T20 — `report-agent`: refine, block refine, revert**
  Depends on: T19
  Do: PROJECT.md §6.3. Actions `refine` (whole report), `refine_block`, `revert` (creates a new version copying an old spec), `answer_clarification`. Re-run only changed blocks. Every version gets a one-line `change_summary`.
  Verify: tests for each action with `MockProvider`; version numbers increase; unchanged blocks are not re-executed.
  Done: 2026-12-09 — `report-agent` now handles `refine`, `refine_block`, `revert` and `answer_clarification`.
  - Access: analyst or higher, and only the report owner or a project admin (`access.ts`). Every action except revert is rate-limited.
  - Versioning: `createVersionRecords` takes current+1 under a row lock, moves `current_version` and adds a running run; the response is 202 and the pipeline runs in the background through a generic `runReportJob` that audits `report.<action>`.
  - `finishSpec` runs only new blocks, blocks with changed SQL (whitespace and trailing `;` normalized) or blocks with no reusable result. It reuses the results of the latest successful run, and re-narrates unless nothing ran and the block set is unchanged.
  - refine (smart model → `RefinedSpec` + change summary). refine_block (`RefinedBlock`; id forced, target always re-runs). revert (copies the old spec; reuses that version's results and narrative; no LLM call). answer_clarification (re-plans "question (clarification → answer)", keeps the original question; summary "Netleştirme: …").
  - Tests: 3 Deno tests including an integration test with 4 steps and an execution counter. refine: v2, 2 of 3 blocks ran and the KPI result was reused. refine_block: v3, 1 ran. revert: v4, 0 ran and 0 LLM calls. Clarification: v2 has a full report.
  - Live check over HTTP: viewer 403. Analyst refine "Sadece İzmir ve Ankara… ilk 10" → succeeded in 13 s with change summary "Rapor İzmir ve Ankara şehirleriyle sınırlandırıldı…".
  - Found during the live check: the free-tier `gemini-3.8-flash` allows only 20 requests/day. GeminiProvider now falls back smart → fast immediately on a daily-quota 429 (and skips the smart model for 15 min); SQL repairs now use the fast model, so a report costs one smart call.

- [x] **T21 — `run-report`, schedules and `export-report`**
  Depends on: T19
  Do:
  - `run-report`: rerun a saved version with fresh data; user mode (viewer+) or secret mode (n8n) with `owner_id` impersonation limited to the schedule owner's permissions.
  - RPC `due_schedules()` (secret only) and `mark_schedule_sent(id)`.
  - `export-report`: CSV of a run's table/chart block results, row cap, audited.
  Verify: tests for permissions (viewer can rerun, cannot refine), secret mode rejects a wrong secret, export writes an audit row.
  Done: 2026-12-09 — `run-report`, schedule RPCs and `export-report`.
  - `run-report`: reruns a saved version with fresh data and no planning or repair (`maxRepairs: 0`), using the actor's own context, so sensitive columns are guard-blocked for viewers. Narration is optional (`narrate`, default true, rate-limited); the response has blocks + results without SQL, for the console and the n8n email.
    - User mode: viewer+ and the `can_read_report` rules (unreadable drafts answer 404).
    - Secret mode (n8n): needs the caller secret and `scheduleId`, and acts as the active schedule's owner, who must still be analyst+.
    - Audits `report.run` + `query.execute`.
  - RPCs `due_schedules()` and `mark_schedule_sent(id)`: security definer, service_role only. Due = active, owner active and analyst+. Marking sent moves `next_run_at` and audits `schedule.delivered`; the generic schedule audit trigger now skips bookkeeping-only updates.
  - `export-report`: CSV (BOM, RFC 4180, formula-injection safe, ASCII file name) for table and chart blocks of a run, capped at `QUERY_ROW_CAP`. Audits `report.export`, plus `export.large` at ≥500 rows for WF-03. The secret caller may export only scheduled runs, as their owner.
  - Both functions are enabled with `verify_jwt: false`; they authenticate in code.
  - Tests: 9 Deno tests (actor rules, visibility matrix, CSV, export rules, viewer rerun on the DB) plus an HTTP suite against the served functions:
    - viewer reruns (200) and cannot refine (403); viewer CSV export writes an audit row; KPI export answers 400;
    - wrong caller secret 401; no schedule 400; unknown schedule 404; server export of a user run 403;
    - full delivery: due → run as owner → export → mark sent, with no double audit.
  - Live: analyst rerun with fresh Gemini narration in 1.6 s.

- [x] **T22 — `admin` function**
  Depends on: T12
  Do: invite user by email (Auth admin API), set org role, grant/revoke project role, deactivate user. Org admin only (MFA `aal2` enforced for role changes). Everything audited.
  Verify: tests for each action and for non-admin rejection.
  Done: 2026-12-09 — `admin` Edge Function with invite_user, set_org_role, grant_project_role, revoke_project_role and deactivate_user.
  - Access: only active org admins and owners, and every action needs `aal2` while `app_settings.require_admin_mfa` is on. The caller now carries `aal` from the JWT. Denials are audited as `permission.denied`.
  - Rules: same organization only (other users answer 404); no change to your own role and no self-deactivation; only owners grant, take or change the owner role; the last active owner stays.
  - Changes run in a transaction with `request.jwt.claims` set to the acting admin, so the audit triggers on profiles and project_members record the real actor. Each action also writes `admin.<action>`.
  - Invite: Auth admin `inviteUserByEmail` (the mail lands in Mailpit) + a profile in the admin's org. An existing email answers 409 (GoTrue would silently re-invite an unconfirmed user). The auth user is deleted again if creating the profile fails.
  - Deactivate: `is_active=false` (every permission helper checks it), pauses the user's schedules and bans the auth user.
  - Tests: 4 rule unit tests + an HTTP suite (6 steps). An analyst is rejected and audited; an aal1 admin is rejected with MFA on; invite / 409; org role change with the trigger actor = admin; grant / revoke / 404; deactivate → inactive, banned, audited, and later changes answer 409.

- [x] **T23 — Function integration suite**
  Depends on: T16–T22
  Do: `supabase/functions/tests/integration.test.ts` running against `supabase functions serve` with `LLM_PROVIDER=mock`: sign in as each demo user and exercise the permission matrix across all functions.
  Verify: `make test` includes it and is green.
  Done: 2026-12-09 — `supabase/functions/tests/integration.test.ts` (7 steps) via `scripts/test-integration.sh`: stops a running `make up` server, serves the functions with a copy of the env using `LLM_PROVIDER=mock`, runs the suite and restores the normal server.
  - Matrix covered:
    - no credentials → 401 on all 7 functions; secret key without the caller secret → 401;
    - create: viewer and other-project 403, analyst 202 → succeeded;
    - refine: viewer and other-project 403, project admin on an analyst's report 202 → v2; owner revert → v3;
    - drafts 404 for viewers until saved (saved via PostgREST as the analyst, which checks RLS); rerun by viewer 200, other project 403;
    - export: viewer 200 and audited, other project 403;
    - ingest, connect and profile are project-admin only;
    - admin: analyst and viewer 403; a granted role works across functions and revoking it removes access.
  - Fixed along the way: the offline (mock) refine returned narration fields that the strict `PlannedSpec` rejects (unit test added).
  - `make test` = pgTAP + Deno + integration, green. test-console and test-mobile print "skipped" until T25/T32 scaffold the apps.

### Phase 4 — Evals

- [x] **T24 — NL→SQL eval suite**
  Depends on: T19
  Do: `evals/` with 20 golden questions per demo project (Turkish, varied difficulty: filters, time comparisons, top-N, ratios, window functions) and the expected SQL. Runner calls the planning step, executes generated and expected SQL, compares result sets (order-insensitive where appropriate, numeric tolerance), and writes `evals/report.md` (accuracy, latency, failures with diffs). `make eval`.
  Verify: runner works with `MockProvider` fixtures; with Gemini (if key present) record the accuracy in the task note. Target ≥ 80%; if lower, improve prompts/context and note what changed.
  Done: 2026-12-09 — `evals/` is a Deno project that reuses the report-agent pipeline.
  - Golden set: 40 golden questions (20 per project, Turkish; easy/medium/hard; filters, time comparisons, top-N, ratios, window functions, seasons, weekdays). Each has expected SQL that runs through the real SQL guard + read-only executor; top-N boundaries were checked for ties.
  - Runner: plans with `planReport`, executes with `executeBlocks` (repairs included), and compares every block with the expected result (execution accuracy). The comparison ignores column names, allows numbers within 0.5 % or equal after rounding to the coarser precision, accepts fraction vs percentage, keeps ranking order when asked, uses `compareColumns` to skip free-form labels, and matches several KPI blocks that together answer a one-row question. It writes `evals/report.md` (accuracy by project and difficulty, latency, tokens, model calls, failure diffs) and `results.json`.
  - Commands: `make eval` (Gemini), `make eval-mock` (MockProvider fixtures built from the golden SQL → 40/40, checks the runner end to end), `make test-evals` (9 comparator tests). Added to `make test` and `make check`.
  - Gemini run 1: 33/40 (82.5 %). The smart model's free-tier daily quota was already used up, so every plan ran on `gemini-3.5-flash-lite` via the fallback. Two failures were HTTP 429/503 and two were comparator gaps.
  - Changes after run 1:
    - Profiling stores up to 20 most frequent values (was 5).
    - The planning context marks "values (complete list)" when every distinct value is known.
    - The prompt rule now requires exact, character-for-character filter literals (the model had written 'Izmir').
    - The runner retries a question once after an API outage, the comparator is rounding-aware, and KPI blocks can be combined.
  - Gemini run 2: **36/40 (90 %)** — easy 100 %, medium 94 %, hard 70 %; planning median 1.8 s (fast model). Remaining failures are model interpretations (long instead of wide format, a city total instead of per dealer, a percentage computed differently).

### Phase 5 — Console (Next.js)

- [x] **T25 — Console scaffold, auth and design system**
  Depends on: T11
  Do: Next.js (App Router, TypeScript strict) in `apps/console`; Tailwind + shadcn/ui; `design/tokens.json` + generator script producing CSS variables (light/dark) and the Dart theme file for mobile; `@supabase/ssr` auth (email OTP + password for demo users), middleware-protected routes, MFA enrolment/challenge screen for admins; app shell with sidebar (Ask, Reports, Data, Members, Audit) and project switcher; Turkish l10n file; security headers and CSP in `next.config`.
  Use the 21st MCP to choose the shell, sidebar and sign-in components.
  Verify: `npm run lint && npm run build` in `apps/console`; sign in as each demo user works; sidebar items hidden according to role.
  Done: 2026-12-09 — `apps/console` runs Next.js 16.5 (App Router, strict TS), Tailwind 4 and shadcn/ui (radix-nova).
  - Design tokens: `design/tokens.json` holds light/dark colours, radius, spacing and fonts. `tools/tokens` (`npm run tokens`; `--check` in `make check`) generates `apps/console/app/tokens.css` (`--ni-*` variables mapped onto the shadcn roles) and `apps/mobile/lib/theme/tokens.g.dart` (a `NekoColors` ThemeExtension plus `NekoTokens`).
  - Auth: `@supabase/ssr` browser and server clients. `proxy.ts` (Next 16's middleware) refreshes the session with `getClaims()` and redirects signed-out visitors to `/login?next=…`. Sign-in works by password or by e-mail OTP; OTP uses `shouldCreateUser: false` because users are invited, never self-registered. Auth errors map to Turkish messages, and `next` only accepts same-site paths.
  - MFA: `/mfa` enrols TOTP (QR code plus secret) or challenges an existing factor. The app layout sends org admins there while `require_admin_mfa` is on and the session is not aal2.
  - Session layer: `lib/session.ts` gives profile, org role, projects with the effective role (org admins count as project_admin) and the current project from an httpOnly cookie. A server action switches projects and only accepts the user's own projects. Deactivated or profile-less users are signed out with a reason.
  - Shell: modelled on the 21st "Dashboard Shell" (https://21st.dev/@isaiahbjork/components/app-dashboard-shell) and rebuilt on shadcn and the tokens. It has a collapsible 240 px/64 px rail (state in a cookie, so it never flashes), a Sheet drawer under 768 px, a project switcher, breadcrumb and a user menu (theme light/dark/system via next-themes, sign out).
  - Roles: `lib/nav.ts` decides what each role sees — Ask analyst+, Reports viewer+, Data project_admin, Members org admin, Audit org admin or project_admin. Every area page renders a forbidden state when not allowed; RLS and functions still enforce the real rules.
  - Pages and messages: area pages are placeholders for T26–T31. Every area has loading, error and empty states, and there is a not-found page. All UI text is in `messages/tr.json` via next-intl (single locale `tr`).
  - Security: the CSP is set in `proxy.ts`, not in `next.config`, because a per-request nonce needs the proxy. It is `script-src 'self' 'nonce-…' 'strict-dynamic'` (all 18 script tags carry the nonce); `connect-src` allows only the Supabase API (http + ws); `frame-ancestors 'none'`. `next.config` sets the static headers (nosniff, DENY, Referrer-Policy, Permissions-Policy, COOP, HSTS in production) and `poweredByHeader: false`. Cache Components and partial prefetching stay off because every page is per-user.
  - Verify results:
    - `npm run lint` and `npm run build` are green.
    - 14 vitest tests cover nav/roles, CSP, auth helpers and initials.
    - `make smoke-console` signs in all four demo users with real auth cookies against `next start`: home redirect, sidebar items, forbidden pages and `/login` redirect all pass.
    - With `require_admin_mfa` on, the admin was sent to `/mfa`.
  - Tooling: `scripts/console-env.sh` (run by `make up` / `make console`) writes the console's `.env.local` with only the API URL and the publishable key.
  - Note: the root now has a `typescript ~5.9` dev dependency. npm had hoisted TypeScript 7 as the peer of `ts-api-utils`, which typescript-eslint cannot load yet.

- [x] **T26 — Ask and report view**
  Depends on: T25, T19
  Do: Ask page (prompt box, optional Web Speech API voice button, AI starter questions for the project). Report page: live step timeline via Realtime; KPI cards (count-up), charts (Recharts per `chart` type), sortable data table (TanStack), narrative, assumptions, "What the AI did" drawer (intent, SQL with syntax highlight, rows, duration, repairs), suggestion chips, clarification UI with options. Loading/empty/error states.
  Verify: vitest for the block renderer with fixture specs; manual check noted in the task (ask 3 questions as analyst).
  Done: 2026-12-09 — Ask page and live report view.
  - Ask page: prompt box (Enter sends, Shift+Enter adds a line), Turkish voice dictation through the Web Speech API (hidden when unsupported; Permissions-Policy allows the microphone for this origin only), 10 AI starter questions from profiling, and the user's 5 most recent reports. Function errors map to Turkish messages via the error codes.
  - Report page:
    - The server renders the first state; `useReport` then follows `report_runs` over Realtime, with a 3 s poll while a run is active as a fallback.
    - Step timeline built from `report_runs.steps`: pending, running, skipped and failed steps, an n/m count and durations.
    - KPI cards (count-up, which respects reduced motion; Turkish number, ₺ and % formats; change against `compareColumn`).
    - Recharts line/bar/stacked/area/pie charts. Long-format results are pivoted per series, and colours come from the chart tokens.
    - Sortable TanStack Table v9 (numeric sort, planned columns only, truncation note).
    - Narrative rendered as plain text: paragraphs, bullets and bold only, no HTML from the model.
    - Assumptions, suggestion chips (they refine the report), clarification options or a free answer.
    - "What the AI did" drawer: per block the intent, highlighted SQL with a copy button, rows, duration and repairs (failed SQL plus error), and run totals (duration, rows read, tokens).
    - Every block has loading (skeleton), error and empty states. Refine controls follow report-agent's `assertCanChange` rule (owner or project admin).
  - Planning prompt now states that percent KPIs are already in percent.
  - Verify results:
    - 30 vitest tests pass (block renderer with a fixture spec covering KPI/chart/table/error/empty/skeleton states and sorting; narrative escaping; timeline; chart pivot; formatting; SQL tokenizer; tolerant run parsing).
    - Lint, typecheck and build are green.
    - Manual check with `npm run smoke:ask --workspace apps/console`: the analyst asked 3 questions with Gemini.
      - "Bu yıl bölgelere göre toplam ciro" → KPI + chart (5 rows), 3.3 s.
      - "Son 6 ayda aylık sipariş sayısı" → line chart (6 rows), 3.1 s.
      - "En çok ciro getiren 10 ürün" → table (10 rows), 3.1 s.
      - All succeeded with a narrative. Realtime delivered 8–12 run events per report, and each report page rendered all of its blocks and the analysis.

- [x] **T27 — Refinement UX**
  Depends on: T26, T20
  Do: refine input on the report, per-block refine menu, assumption "Not right" action, version timeline with change summaries, compare two versions side by side, revert, save, rate (thumbs + comment); project admins can promote a positively rated report's queries to verified queries.
  Verify: vitest for timeline/compare logic; manual check of v1→v2→v3→revert noted in the task.
  Done: 2026-12-09 — Refinement UX on the report page.
  - Refine and block menu: a sticky refine bar; a per-block menu with presets (other chart types, table, chart, top 10) and a free instruction dialog; "Doğru değil" on each assumption prefills the refine bar.
  - Versions panel: a timeline with change summaries, instruction, author and time; a revert confirmation; pick two versions to compare. `/reports/[id]/compare` shows both versions side by side (each with its latest successful run) plus a block diff (added/removed/changed/same, title and assumption changes).
  - Save, rate and promote:
    - Save toggle. Saving shares the report with viewers.
    - Thumbs up/down with an optional comment for every reader. Writes use update-then-insert, because the column grant only allows changing rating and comment, so an upsert is refused.
    - Project admins can promote the queries of an up-rated report to verified queries (checkbox per block; the question names the block when there are several).
  - New migration `report_curation_audit`: audits `report.save`/`report.unsave` and `verified_query.insert|update|delete` (pgTAP: 6 new checks, 46 in total).
  - Prompt: block refinement must keep the block's filters, period and grouping unless the instruction changes them. The first walk-through had dropped the v2 region filter while turning a chart into a table.
  - Verify results:
    - 40 vitest tests pass (spec diff, compare pair/selection, presets, promotion rows, feedback save).
    - Lint, typecheck and build are green.
    - Manual check with `npm run smoke:refine --workspace apps/console` (Gemini), all checks passed:
      - v1 "Bu yıl bölgelere göre ciro ve sipariş sayısı" → v2 "Rapor Marmara ve Ege bölgeleri ile sınırlandırıldı." → v3 block `bolge_ciro_grafik` turned into a table, keeping the `region IN ('Marmara','Ege')` filter → v4 "v1 sürümüne geri dönüldü", with the same blocks as v1.
      - Save, rating (down, then changed to up) and admin promotion work; an analyst cannot promote.
      - The audit log has create/refine/refine_block/revert/save/verified_query.insert.
      - The compare page shows v1 ↔ v3 with the changed block.

- [x] **T28 — Reports library, schedules, exports**
  Depends on: T27, T21
  Do: library per project (search, owner filter, last run), rerun, schedule dialog (daily/weekly, time, Europe/Istanbul), CSV export, print stylesheet for PDF via browser print.
  Verify: viewer sees library and can rerun/export but has no ask/refine controls.
  Done: 2026-12-09 — Reports library, rerun, schedules, CSV and print.
  - Library (`/reports`): the project's reports visible under RLS (own plus saved), with search over title and owner (Turkish casing, accent- and ı/i-insensitive), filters for all, mine (analyst+) and saved, a version badge, a saved badge, a scheduled badge, and last run status, time and trigger. Empty states differ for analysts and viewers.
  - Report page:
    - Rerun for every reader, through `run-report`; Realtime shows the new run.
    - A rerun's fresh narrative and suggestions (stored on the run) take precedence over the version's.
    - Per-block CSV download through `export-report` (Content-Disposition file name, audited server-side).
    - "Yazdır / PDF" via `window.print()`. The print stylesheet hides the sidebar, header and controls and keeps blocks whole, and the token generator now emits the light palette for `.dark` under `@media print`.
  - Schedule dialog (analyst+): daily or weekly, weekday, time in Europe/Istanbul. It lists the user's schedules with next run and last delivery, and can pause, resume or delete them; the database trigger computes `next_run_at`.
  - Verify results:
    - 46 vitest tests and 5 token tests pass; lint, typecheck and build are green.
    - `npm run smoke:viewer --workspace apps/console` passes:
      - The viewer's library lists the saved report, with no Ask entry and no "mine" filter.
      - The report page offers rerun and print but no refine bar, block menu, save or schedule.
      - Viewer rerun → 200 succeeded, with no SQL in the response. CSV export → 200 `text/csv` with BOM. Refine → 403. Schedule insert is refused by RLS.
      - The analyst's weekly schedule got `next_run_at` 2026-12-14 08:00 Istanbul.
      - `report.run` and `report.export` were audited for the viewer.
  - Smoke checks now look for rendered markup, because next-intl also serializes all messages into the page.

- [x] **T29 — Data sources and dictionary**
  Depends on: T25, T16, T17, T18
  Do: data source list; CSV upload with progress; PostgreSQL connect form; profiling progress; dictionary editor (table/column descriptions, semantic type, sensitive flag, enable/disable table, approve); metrics glossary editor; verified queries list.
  Verify: project admin can upload a small CSV and ask a question about it end to end (note the result).
  Done: 2026-12-09 — Data page (project admins).
  - Sources: data source cards (kind, status with error detail, approved tables, re-profile); the page refreshes while a source is ingesting or profiling.
  - CSV upload dialog: Turkish file names become snake_case table names; the Storage path matches the server's rule. The upload goes to the private `uploads` bucket over XHR with % progress, then `ingest-file`, then `profile-source`, shown in a live step list.
  - PostgreSQL connect dialog: the URL is a password field and is never shown again (Vault on the server), then `connect-source`, then `profile-source`.
  - Dictionary editor:
    - Tables are grouped by source with approval markers.
    - Table description with the AI suggestion one click away, and an "use in questions" toggle; approve or unapprove.
    - Per-column semantic type, description (AI text as placeholder), sensitive flag (with an AI hint), samples, distinct count and null rate.
    - Only changed fields are written.
  - Metrics glossary editor: add, edit, approve, delete; duplicate names are reported. Verified queries list with highlighted SQL and delete.
  - Verify results:
    - 52 vitest tests pass (names, against the server's path regex; stage statuses; column diffs); lint, typecheck and build are green.
    - `npm run smoke:data --workspace apps/console` as admin@demo.local on Neko Parts:
      - A 10-row campaign CSV was uploaded (Storage 200) and ingested with columns kampanya:text, kanal:text, ay:text, butce_tl:integer, potansiyel_musteri:integer.
      - Profiling took 2.2 s (gemini-3.5-flash-lite) and produced a draft description; the table was approved and the Data page listed it.
      - "Kampanya bütçelerinde kanallara göre toplam bütçe ne kadar?" succeeded in 3.1 s with exactly the CSV totals (Arama Motoru 175 000, Sosyal Medya 135 000, Etkinlik 88 000, E-posta 28 500).
      - The table was then disabled so it stays out of the demo's AI context.

- [x] **T30 — Members and permissions**
  Depends on: T25, T22
  Do: org members table (invite, org role, deactivate), project role matrix (users × projects), confirmation dialogs for privilege changes.
  Verify: changes appear in the audit log; non-admins cannot open the page.
  Done: 2026-12-09 — Members page for org admins, built on the `admin` function.
  - Org members table: name, e-mail, org role select, active/deactivated status, deactivate button, and an invite dialog (e-mail, name, org role).
  - Project role matrix: users × projects with none/viewer/analyst/project_admin; org admins show as "Tüm projeler (yönetici)".
  - Every privilege change goes through a confirmation dialog that warns about elevations; revokes and deactivation use a destructive button.
  - The UI mirrors the server rules: only owners see or assign the owner role, and you cannot edit yourself. Conflict and forbidden errors have their own Turkish messages.
  - Verify results:
    - 56 vitest tests pass (matrix, elevation, request mapping, Turkish sort); lint, typecheck and build are green.
    - `npm run smoke:members --workspace apps/console` passes:
      - The owner sees the page and the analyst gets the forbidden state; the admin function returns 403 to the analyst.
      - Invite → grant viewer → analyst → revoke → org admin → member → deactivate all returned 200, and changing your own role is refused (400).
      - The audit log has admin.invite_user, member.project_role_insert/update/delete (with the project), member.org_role_change and admin.deactivate_user, all with the owner as actor.

- [x] **T31 — Audit and activity**
  Depends on: T25, T07
  Do: audit log page (filters: user, project, action, date range; detail drawer showing JSON details and SQL), per-user activity view (reports created/run/refined/exported/received), CSV export of filtered audit rows (audited).
  Verify: every action from T26–T30 appears with the right actor and project.
  Done: 2026-12-09 — Audit page for org admins (whole org) and project admins (their current project only).
  - Log tab:
    - Filters for user, project, action (single action or family) and an Istanbul date range. They live in the URL, and malformed values are dropped.
    - 50 rows per page with a total count and Turkish action labels.
    - Detail drawer: action and entity, a link to the report, highlighted SQL when the row carries it, and the full JSON details.
  - Activity tab: per user, reports created, runs, refinements (refine, block refine, revert, clarification), exports and schedule deliveries received. It uses the new `audit_activity()`, a SECURITY INVOKER function, so RLS decides what counts. Default range is the last 30 days.
  - CSV export (`/audit/export`):
    - Filtered rows, up to 10 000, fetched 1 000 at a time because of the API row cap.
    - UTF-8 BOM, CRLF, and spreadsheet formula cells neutralized.
    - Every export is recorded first through `record_audit_export()` (SECURITY DEFINER, `search_path=''`, org admin or project admin of that project only) as `audit.export`, with filters and row count.
  - Migration `audit_console`; pgTAP adds 7 checks (53 in total): counts, project filter, the project admin's RLS scope, the export permission, and the export audit row.
  - Verify results:
    - 63 vitest tests pass (filter parsing, Istanbul ranges, links, CSV escaping, detail helpers); lint, typecheck and build are green.
    - `npm run smoke:audit --workspace apps/console` passes:
      - Each of the 18 T26–T30 actions shows up on the filtered page with the right actor and project and the matching count. For example: report.create/run/refine/refine_block/revert/save and schedule.insert by the analyst; report.run/export by the viewer; verified_query.insert, data_source.ingest/profile, member.project_role_* and admin.* by the owner; all in Neko Parts where the action is project-scoped.
      - The activity view lists the analyst (16 created, 9 runs, 15 refinements, 8 exports, 8 received).
      - The CSV export returned 18 rows, the same as the log, and was audited.
      - Analyst and viewer get the forbidden page and a 403 on export.
  - Note: rows written by functions through the secret key (e.g. `data_source.insert`, AI sensitive-column suggestions) have no actor. The matching user-level row (`data_source.ingest`, `data_source.profile`) carries the actor.

### Phase 6 — Mobile (Flutter)

- [x] **T32 — Mobile scaffold**
  Depends on: T11, T25 (for the generated Dart theme)
  Do: `flutter create` in `apps/mobile` (org `com.yavuzsoylu`, project `neko_insight`, platforms ios/android); packages via `flutter pub add`: `supabase_flutter` (2.x, initialize with `publishableKey`), `flutter_riverpod`, `go_router`, `fl_chart`, `speech_to_text`, `pdf`, `printing`, `intl`, `flutter_localizations`; generated theme from tokens; Turkish ARB; sign in (OTP + demo password); project picker; config via `--dart-define` (`SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`). iOS/Android permission strings for microphone and speech recognition.
  App icon: use `design/app-icon/` (`icon-1024.png` full-bleed, no alpha, for iOS and the legacy Android icon; `android-foreground.png` plus a white background for the Android adaptive icon) through `flutter_launcher_icons`. Do not pre-round the corners; the OS applies the mask. `icon-rounded-preview.png` is only a preview.
  Verify: `flutter analyze` clean; `flutter test` green; app builds for the simulator (`flutter build ios --simulator` or `flutter build apk --debug`).
  Done: 2026-12-09 — Flutter app `apps/mobile` (Flutter 3.47.6).
  - Created with org `com.yavuzsoylu`, project `neko_insight`, iOS and Android only.
  - Packages added with `flutter pub add`: supabase_flutter 2.18, flutter_riverpod 3.5, go_router 18, fl_chart, speech_to_text, pdf, printing, intl, flutter_localizations, flutter_launcher_icons.
  - Lints: flutter_lints plus strict casts, inference and raw types, and extra rules.
  - Config:
    - Only `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, via `--dart-define-from-file`, and `Supabase.initialize(publishableKey:)`.
    - `AppConfig` refuses secret and legacy keys and shows a Turkish setup screen instead of starting.
    - `scripts/mobile-env.sh` (run by `make up`) writes the git-ignored `config/local.json` (iOS, 127.0.0.1) and `local-android.json` (10.0.2.2). `config/example.json` is committed.
  - Theme only from the generated `tokens.g.dart` (light and dark ColorScheme, radii, `context.neko`). Turkish ARB `lib/l10n/app_tr.arb`.
  - Sign-in: password (demo) or a 6-digit e-mail code, for existing users only (`shouldCreateUser: false`). Supabase auth error codes map to Turkish messages.
  - Session: profile and visible projects with the same effective-role rule as the console and RLS; deactivated accounts get a clear error.
  - Project picker with loading, empty and error states; a single project is opened directly.
  - go_router redirects: splash while the session restores, then login, picker, home. Home has project and role, switch project, sign out, and Ask/Reports tabs (placeholders until T33–T35).
  - Platform:
    - iOS microphone and speech recognition usage strings (Turkish), `NSAllowsLocalNetworking`, display name NekoInsight.
    - Android RECORD_AUDIO and the RecognitionService query; cleartext http allowed only in the debug manifest.
    - Launcher icons from `design/app-icon` (iOS without alpha; Android adaptive foreground on white).
  - Makefile: `make mobile`, `make mobile-android`, and `make test-mobile` (analyze + test).
  - Verify results:
    - `flutter analyze`: no issues.
    - `flutter test`: 11 tests pass. They cover config, roles and projects, redirects and the auth error map, plus widget flows with fake repositories: password sign-in with a wrong-password message, then picker, home and sign-out; e-mail code sign-in with code validation that opens the only project; empty projects; a deactivated account.
    - `flutter build ios --simulator --debug --dart-define-from-file=config/local.json` built `Runner.app` in 36 s. It was installed and launched on the iPhone 17 simulator and the login screen rendered.

- [x] **T33 — Ask screen**
  Depends on: T32, T19
  Do: text input, microphone button with on-device speech-to-text (`tr_TR`), starter questions, live step timeline via Realtime.
  Verify: widget tests for the timeline states.
  Done: 2026-12-09 — Ask tab in the mobile app.
  - Ask screen:
    - Question box with a microphone button. `speech_to_text` uses `tr_TR` with `onDevice: true` and dictation mode, so audio stays on the device. Permission is asked on first use, and a Turkish message appears when recognition is unavailable.
    - The project's starter questions are tappable chips, with loading, empty and error states.
    - Agent error codes map to Turkish messages. Viewers get a "requires analyst" state instead of the form.
  - Live progress:
    - `SupabaseReportRepository.watchRun` follows the `report_runs` row over Realtime, with a 3 s poll fallback, and completes when the run finishes.
    - `StepTimeline` shows pending, running, done (with duration), failed and skipped steps with an n/m progress bar. It is a port of the console's timeline rules: guard and repair appear only when reported, a cut-short step shows as failed, and steps after an early stop show as skipped.
    - When the run succeeds, "Raporu aç" opens `/reports/:id` (filled in by T34); a clarification leads to the same page. "Yeni soru" starts over.
  - Verify results:
    - `flutter analyze` is clean; 25 tests pass.
      - Timeline logic: active, guard/repair, failed, succeeded, tolerant parsing, error codes.
      - StepTimeline widget states: running, succeeded, failed/skipped, clarification.
      - Ask flow with fake repositories: starter chip, then live timeline, then open report; a rate-limit error; voice dictation filling the box; voice unavailable; viewer blocked.
    - Opt-in live test (`flutter test test/live --dart-define=LIVE=true`) as the analyst against the local stack: 10 starter questions; "Bu yıl bölgelere göre toplam ciro" succeeded with 6 live updates (running, then succeeded), all five steps done; an unknown project returned an AgentException.
    - The simulator build passes.

- [x] **T34 — Report screen and refinement**
  Depends on: T33, T20
  Do: renderer for KPI/chart/table/narrative/assumptions using the same `ReportSpec`; "What the AI did" bottom sheet; suggestion chips; refine by text or voice; version switcher with change summaries; clarification options.
  Verify: widget tests rendering fixture specs (one per block type) and the refine flow with a fake repository.
  Done: 2026-12-09 — Mobile report screen (`/reports/:id`).
  - Contracts: Dart copies of `ReportSpec`, blocks, `BlockResult` and run results, parsed defensively like the console (invalid blocks dropped). Turkish formatting: ₺, %, thousands, Istanbul dates.
  - Blocks:
    - KPI cards (value and change against `compareColumn`).
    - fl_chart line, area, bar, stacked bar and pie charts. Long-format results are pivoted per series; series colours and legend come from the chart tokens.
    - Horizontally scrollable table with planned columns only, the first 50 rows and a truncation note.
    - Loading, error and empty state per block.
  - Text: narrative as plain text (paragraphs, bullets, bold only); assumptions with "Doğru değil", which prefills the refine bar.
  - "Yapay zekâ ne yaptı?" bottom sheet: run totals (duration, rows read, tokens), and per block the SQL (selectable, copy), rows, duration, errors and repaired queries.
  - Refinement:
    - Sticky refine bar by text or voice (shared `VoiceButton`, `tr_TR` on-device), suggestion chips, and a per-block "Bu bölümü değiştir" dialog.
    - The new run is followed live with the step timeline, then the new version is shown.
    - Clarification options or a free answer go through `answer_clarification`.
  - Versions: a switcher sheet with change summaries, the instruction, author and time. An old version is shown read-only with its latest successful run, with "Güncel sürüm" and "Bu sürüme dön" (revert with confirmation).
  - Permissions mirror `assertCanChange`: only the owner or a project admin gets refine, revert and suggestions. Others read only and can still open the AI details, as in the console.
  - Verify results:
    - `flutter analyze` clean; 38 tests pass.
    - Fixture spec with one block of each type plus empty, error and invalid blocks: KPI ₺ value with %25 change, BarChart, LineChart, PieChart, table cells, narrative, assumptions, suggestions.
    - Refine flow with the fake repository: refine runs live and then shows v2; "Doğru değil" prefills; block refine; version switcher, then old version, then revert; clarification answer; read-only reader with the AI details sheet; a project admin on someone else's report; not found.
    - Formatting, pivot, narrative and permission unit tests.
    - The live test against the local stack also covers this screen's data: report load (KPI and chart blocks with results and narrative), then refine (v2 "Bölgeler Marmara ve Ege ile sınırlandırıldı."), versions [2, 1], and v1 shown as an old version with a successful run.
    - The simulator build passes.

- [x] **T35 — Library, history, PDF share**
  Depends on: T34, T21
  Do: saved reports, my history (runs I triggered), rerun, PDF export/share of a report.
  Verify: widget tests; manual run on the simulator noted in the task.
  Done: 2026-12-09 — Mobile Reports tab, rerun and PDF.
  - Reports tab:
    - "Raporlar": the project's readable reports (own and saved, by RLS) with Turkish-folded search over title and owner ("IZMIR" finds "İzmir"), filters Tümü / Kaydedilenler / Benim (analyst+), a saved badge, version, and last run status and time.
    - "Geçmişim": runs I triggered in the project (status, version, time, scheduled tag).
    - Pull to refresh, loading, empty (analyst and viewer variants) and error states. Lists refresh when the tab opens or a report closes.
  - Report menu:
    - "Yeniden çalıştır" (any reader, through `run-report`).
    - "PDF olarak paylaş": the `pdf` package builds an A4 document (header, title, question, KPIs, chart data and tables up to 50 rows, analysis, assumptions, page numbers) and `printing` opens the system share sheet.
    - Inter (SIL OFL, licence bundled) is bundled for Turkish glyphs offline, and is now also the app font from the tokens.
  - Fixes found on the simulator:
    - Signing out and in again could leave a single-project user on the picker; `/projects` now redirects home when there is only one project, and "Projeyi değiştir" is hidden then.
    - Month axes on charts use short labels ("Haz 26") and label density follows the width (they overlapped).
    - Step durations use Turkish formatting ("1,2 sn").
  - Verify results:
    - `flutter analyze` clean; 45 tests pass. New tests cover: library search and filters, history list, the viewer variant, rerun and PDF from the report menu with a fake share, PDF bytes with the bundled font and safe file names, the single-project redirect, and sign-out/sign-in.
    - Live repository test: library 16 reports including the new one, history 30 runs, rerun succeeded.
    - Manual run on the iPhone 17 simulator, automated as `make mobile-e2e` (integration_test plus `xcrun simctl` screenshots), passed in 55 s. As analyst@demo.local against the local stack:
      - Password sign-in opened Neko Parts directly.
      - Asked "Son 6 ayda aylık sipariş sayısı"; the live timeline went 1/5 → 5/5; the report showed a KPI (49.623) and a monthly bar chart.
      - The AI details sheet opened. Geçmişim listed the new run first.
      - In the library the report was opened and rerun ("Rapor güncel verilerle yeniden çalıştırıldı.").
      - "PDF olarak paylaş" opened the iOS share sheet with son-6-ayda-aylik-siparis-sayisi (PDF, 12 KB).

### Phase 7 — Automation

- [x] **T36 — n8n and Mailpit stack**
  Depends on: T01, M06
  Do: `automation/n8n/docker-compose.yml` with n8n (official image, persistent volume, `Europe/Istanbul`, `N8N_ENCRYPTION_KEY` from env) and Mailpit (SMTP + web UI); `host.docker.internal` mapping; `make up` starts both. Script `automation/n8n/scripts/vault-secrets.sql` (run once by `make env-db`) storing the n8n webhook URL and token in Vault; migration with the `security definer` trigger function that posts sensitive audit events to n8n via `pg_net` (minimal payload, token header).
  Verify: `docker compose ps` healthy; Mailpit UI reachable; inserting a sensitive audit event produces a row in `net._http_response` (n8n may answer 404 until T37).
  Done: 2026-12-09 — n8n and Mailpit run locally; the database posts security alerts to n8n.
  - `automation/n8n/docker-compose.yml`:
    - n8n 3.5.4: `n8n_data` volume, Europe/Istanbul, encryption key and owner from env, telemetry off, `/workflows` mounted read-only, `host.docker.internal` mapping.
    - Mailpit v1.34.1: inbox on :8025, SMTP on :1025.
    - Both have healthchecks; ports are bound to 127.0.0.1.
  - `make up` also runs `make env-db`. That calls `scripts/env-db.sh`, which validates the values and pipes them on stdin to `automation/n8n/scripts/vault-secrets.sql`, storing the webhook base URL (`N8N_WEBHOOK_URL`, default `http://host.docker.internal:5678/webhook`) and `N8N_WEBHOOK_TOKEN` in Vault. `make reset` re-runs it.
  - Migration `security_alert_webhook`:
    - Enables pg_net and adds a `private` schema closed to clients.
    - `private.security_alert_kind`: alerts on a project admin grant, an org admin/owner grant, `export.large`, `data_source.connect`, and the 5th `permission.denied` by one actor within 10 minutes (once per burst).
    - The security definer trigger `audit_log_security_alert` POSTs `{auditId, kind}` to `<url>/neko-security-alert` with an `x-neko-webhook-token` header. It does nothing if Vault isn't set up and never blocks the audited insert.
  - New pgTAP test `security_alert_webhook` (11 checks; 64 in total).
  - Verify results:
    - compose ps: both healthy; Mailpit UI 200.
    - An `export.large` audit insert produced one `net._http_response` row (404 from n8n, "webhook POST neko-security-alert is not registered", as expected before T37). A `report.view` insert produced none.
    - `supabase db lint` clean.

- [x] **T37 — n8n workflows**
  Depends on: T36, T21
  Do: create WF-01, WF-02, WF-03 (PROJECT.md §3.3) as JSON in `automation/n8n/workflows/`; webhook nodes use Header Auth; Supabase calls use the secret key; email nodes use an SMTP credential named `Mailpit SMTP` (host `mailpit`, port `1025`, no SSL, no auth) imported with `n8n import:credentials`. `make n8n-import` imports the credential and workflows (`docker exec -u node <container> n8n import:workflow --separate --input=/workflows`) and publishes each one with `n8n publish:workflow --id=<id>` (`update:workflow --active` is deprecated). Check the current n8n CLI docs first. Document it in README.
  Verify: trigger WF-01 manually and see the email in Mailpit. If credential import or publishing cannot be automated, mark `[!]` with "needs M08" and say exactly which step is missing.
  Done: 2026-12-09 — WF-01/02/03 in `automation/n8n/workflows/`, imported and published with no manual step, so M08 is not needed.
  - `make n8n-import` (`automation/n8n/scripts/import.sh`):
    - Builds three credentials from `.env.local` and `supabase status`: `Mailpit SMTP` (mailpit:1025, no TLS/auth), `NekoInsight server` (Custom Auth: secret key + `x-nekoinsight-caller`) and `NekoInsight webhook token` (Header Auth).
    - Pipes them into the container, `n8n import:credentials`, then deletes the file.
    - `n8n import:workflow --separate --input=/workflows`, then `n8n publish:workflow --id=…` for each, then restarts n8n.
  - New migration `automation_rpcs`, service_role only:
    - `weekly_digest(p_days)`: per org, the admin recipients plus counts of runs, failures, tokens, creations, exports, large exports, denials, active users and the top 5 reports.
    - `security_alert_details(audit_id)`: kind, org, project, actor, promoted user, recipients; no row for non-alert events.
    - `private.org_admin_emails` helper.
    - pgTAP `automation_rpcs` (8 checks; 72 in total). It found an exclusive period end, now inclusive.
  - Workflows (each has a Settings node with the API URL, console URL and sender):
    - WF-01: due schedules → `run-report` as owner → HTML email (KPIs, narrative, 10-row preview, console link; a failure email instead when the run fails) with the table/chart CSV. The file name comes from Content-Disposition, which n8n ignores by default. Then `mark_schedule_sent`.
    - WF-02: digest with an AI cost estimate (rate in Settings).
    - WF-03: Header Auth webhook → details → email.
    - Email colours come from `design/tokens.json`.
  - `make test-automation` (Node test runner, 7 tests): runs the Code nodes with fake inputs (escaping, Turkish formats, failure path, CSV choice, digest, alert wording) and checks the wiring rules (Header Auth, `Mailpit SMTP`, server credential, no keys in JSON, known nodes).
  - Verify results:
    - WF-01, triggered with `n8n execute` on a due daily schedule for analyst@demo.local: email "Zamanlanmış rapor: Bölgelere Göre Toplam Ciro (Bu Yıl - Marmara ve Ege)" in Mailpit with ₺34.479.558, the Gemini summary, the table and `bolgelere-gore-…-chart.csv` (BOM). `next_run_at` moved to tomorrow 08:00 Istanbul.
    - WF-02, run manually: "Haftalık özet: Neko Demo" to admin@demo.local.
    - WF-03: a real `export.large` insert → pg_net 200 → "Güvenlik uyarısı: Büyük veri dışa aktarımı" to admin@demo.local. Without the token the webhook answers 403.
    - The temporary schedule was deleted afterwards.

### Phase 8 — Hardening and delivery

- [x] **T38 — Security pass and threat model**
  Depends on: T23, T31
  Do: `docs/SECURITY_MODEL.md` (assets, actors, threats, controls, residual risks, mapping to tests); run Supabase security advisors and fix every ERROR and WARN that applies; verify CSP; verify no secret in client bundles (`grep` the built console and mobile outputs for `sb_secret`, `GEMINI`); check rate limits; run `gitleaks` and `osv-scanner -r .` and fix findings.
  Verify: all of the above clean; results summarized in the task note.
  Done: 2026-12-09 — `docs/SECURITY_MODEL.md` (assets, actors, 16 threats with controls and the tests that prove them, residual risks, this pass's results).
  - Supabase advisors (`db advisors` and `issues`):
    - No security findings.
    - The performance info about 10 unindexed foreign keys is fixed (`foreign_key_indexes` migration). Missing primary keys on uploaded `ds_*` tables and unused indexes are accepted as info.
  - CSP and headers checked on the production console: per-request nonce + `strict-dynamic`, `object-src 'none'`, `frame-ancestors 'none'`, `connect-src` = self + Supabase, HSTS, nosniff, `X-Frame-Options DENY`, Referrer- and Permissions-Policy, COOP.
  - Client builds (fresh console production build; obfuscated iOS release build): no secret key, Gemini key, caller secret or webhook token values. The only `sb_secret_` strings are supabase-js and mobile config prefix checks.
  - Rate limits: database-enforced per user per minute (10) and per project per day (300); Deno and pgTAP tests pass.
  - gitleaks: history clean. Working-tree hits are only in git-ignored local files (`.env*`, `supabase/.temp`, `.next` caches, Dart build caches with third-party placeholder keys).
  - osv-scanner `-r .`: no issues (npm 869, pub 119, SwiftPM 1). `deno.lock` isn't supported by osv-scanner, so its 58 npm packages were checked against the OSV API: none vulnerable.
  - Gap found and closed: the `uploads` storage policies had no test. New pgTAP `storage_uploads` (8 checks: private bucket, own-project admin only, no analyst/other-admin/anon access); 80 checks in total.
  - Mobile README documents obfuscated release builds.

- [x] **T39 — CI complete**
  Depends on: T38, T24, T35
  Do: `ci.yml` jobs: `db` (supabase start + `supabase test db`), `functions` (deno check/test with mock LLM), `console` (lint, vitest, build), `mobile` (flutter analyze, test), `deps` (OSV-Scanner), `secrets` (gitleaks), `evals` (only when the `GEMINI_API_KEY` repository secret exists; uploads `evals/report.md` as an artifact). All actions pinned to SHAs; least-privilege permissions per job.
  Verify: push and confirm the workflow passes on GitHub (`gh run watch`).
  Done: 2026-12-09 — `.github/workflows/ci.yml` passes on GitHub (run 48244740530, about 2 minutes).
  - All actions are pinned to release SHAs. Workflow permissions are `contents: read`, with per-job permissions (only the OSV job gets `security-events: write`). Checkout never persists credentials. Tool versions are pinned (Supabase CLI 3.5.0, Deno 2.9.8, Node 26, Flutter 3.47.6).
  - Jobs:
    - `db`: `supabase start` without unused services → pgTAP (80 checks), `db lint --fail-on warning`, and security advisors with `--fail-on warn`.
    - `functions`: fmt/lint/check for functions and evals, plus the eval comparator tests. Then `scripts/ci-env.sh` writes a throwaway `.env.local` (mock LLM, random secrets), the stack starts, functions are served with that env, `make seed` runs, and `make test-functions` (172 passed; the DB-backed tests really run) and `make test-integration` (HTTP permission matrix) follow. The functions log is printed on failure.
    - `console`: tokens check/test, lint, typecheck, vitest, production build, a client-bundle secret grep, and the n8n workflow tests.
    - `mobile`: `flutter analyze` and `flutter test`.
    - `deps`: OSV-Scanner.
    - `secrets`: gitleaks, checksum-verified.
    - `evals`: runs only when the `GEMINI_API_KEY` secret exists (models from repository variables) and uploads `evals/report.md`. It is skipped now because no secret is set.
  - Fixes found on the way:
    - The Edge Function env treated an empty `GEMINI_API_KEY=` line as invalid even with the mock LLM. Empty values now count as unset (with a test).
    - CI must keep Auth's Mailpit for invite emails.

- [x] **T40 — README and demo guide**
  Depends on: T39
  Do: `README.md` with one-paragraph pitch, Scorecard and CI badges, Mermaid architecture, 10-minute quickstart (`make up`, `make env`, `make reset`, `make seed`, run console and mobile), demo users table, screenshots placeholders, security summary, repo health section, eval results. `docs/DEMO.md` with the 5-minute script from PROJECT.md §11 and 15 ready-to-paste example questions per project.
  Verify: follow the quickstart from a clean clone in a temp folder; it works end to end (note any fix).
  Done: 2026-12-09 — README and demo guide.
  - `README.md`: pitch, CI/Scorecard/license badges, real screenshots (mobile timeline and report, WF-01 email; console placeholders), Mermaid architecture, 10-minute quickstart with an `.env.local` key table and local URLs, demo users table, commands, automation, security summary, repo health and eval results (36/40, 90%).
  - `docs/DEMO.md`: the §11 script with exact clicks and commands (including how to make a schedule due for WF-01), 15 example questions per project (★ marks planted insights), refinement examples, troubleshooting.
  - Verify: fresh `git clone` from GitHub into a temp folder, with only `.env.local` copied in. The quickstart steps ran as written, all exit 0:
    - `npm ci`, `make up`, `make reset` (Vault settings re-stored), `make seed` (all tables verified), `make n8n-import`, `make console`.
    - `make smoke-console`: all role checks passed.
    - Console ask through Gemini: succeeded in 13.2 s, 12 realtime events.
    - `make mobile-e2e` from the clone: all 8 checkpoints on the simulator.
  - Fix noted: in the original checkout `supabase link` had pinned PostgREST to the cloud's `v17.1`, which is not published as an image, so `make up` failed there (not in the clean clone). The pin was moved aside and a README note added.

- [x] **T41 — Final end-to-end check**
  Depends on: T40
  Do: run the full demo script; fix every issue found; final `make test`; tidy `TASKS.md`; print the final summary (done, blocked, manual steps left).
  Verify: all tests green; every Part B task is `[x]` or `[!]` with a reason.
  Done: 2026-12-09 — `make smoke-demo` (`apps/console/scripts/smoke-demo.mts`) runs the 5-minute demo end to end against Gemini, n8n and Mailpit and checks every step. Result: 36/36.
  - Ask: report in 6–10 s; the İzmir drop (planted insight) is in the rows; analysis present; the console report page renders "Yapay zekâ ne yaptı?".
  - Refine to İzmir + Ankara with a bar chart (only those cities' dealers shown), a suggestion chip becomes v3, and the revert to v2 creates v4 with the v2 spec.
  - Save + weekly schedule → WF-01 email with the CSV in Mailpit; the schedule moved to next week.
  - Viewer cannot ask/refine (403) but reruns (200); foods cannot read, see or run Neko Parts.
  - A 900-row detail table exported → `export.large` → WF-03 email to admin.
  - The admin audit shows create/refine/revert/query/export/export.large/delivery; the viewer sees only their own rows.
  - The mobile part of the demo is covered by `make mobile-e2e`: typed ask, timeline, report, history, rerun and PDF on the simulator. Voice input is covered by widget tests with a fake recognizer; real speech needs a person.
  - Issues found while scripting the demo were all in the check itself, not the product: the narrative lives on the version spec, the model may label rows "Dealer (City - Group)", and tables are capped at 50 rows unless the question asks for all. The demo leaves its schedule inactive.
  - Final `make test`: exit 0. pgTAP PASS (80), Deno 172 + evals 9 + HTTP matrix, tokens 5, console 63, n8n workflows 7, Flutter analyze clean + 45. CI green on GitHub.
  - Part B: T01–T41 `[x]`. T42 (cloud) is next. M08 isn't needed (T37 automated it).

- [x] **T42 — Supabase Cloud Free deploy and zero-setup quickstart**
  Depends on: T41, M11
  Goal: someone clones the repo and runs the console (and mobile app) locally against the shared cloud backend, with no Docker, no database setup and no Gemini key of their own.
  Do:
  - `supabase link --project-ref $SUPABASE_PROJECT_REF`; `supabase db push`; deploy every function; set function secrets with `supabase secrets set` (Gemini key and model IDs, `LLM_PROVIDER`, `N8N_CALLER_SECRET`). Check that Vault, pg_net and per-project schemas/roles work on the Free plan; adapt migrations if not.
  - Cloud auth: public sign-up disabled (only seeded and invited users), site URL and redirect URLs for `http://localhost:3000`; `require_admin_mfa = false` for the demo org.
  - Seed the cloud project: demo users with `DEMO_PASSWORD`, both datasets ingested, dictionaries profiled and approved, a few saved reports.
  - Commit the cloud client config: only `SUPABASE_URL` and the publishable key (public by design), e.g. `apps/console/.env.cloud` and `apps/mobile/config/cloud.json` (`--dart-define-from-file`). Nothing else.
  - Protect the shared Gemini quota: per-user per-minute limit and a per-project daily AI cap sized to the free tier; friendly Turkish message when the cap is hit.
  - README: "Quickstart (no setup)" first (clone → `npm install` → run console; `flutter run --dart-define-from-file=...`), demo users and password, note that a Free project pauses after 7 idle days; full local mode (Docker, n8n, Mailpit) second.
  Verify:
  - In a fresh clone in a temp folder, with Docker stopped: the console signs in as `analyst@demo.local` against the cloud and a question returns a report; `foods@demo.local` cannot see Neko Parts.
  - The mobile app built with the cloud config signs in and opens a saved report.
  - `gitleaks` clean; built bundles contain no `sb_secret` or Gemini key; cloud Security Advisor shows no ERROR.
  Done: 2026-12-09 — Cloud project jrojhqdpyjbwxgpjlkbw (Free, eu-central-1).
  - Deploy:
    - All 15 migrations and `seed.sql` are pushed.
    - All 7 functions are deployed with `--use-api`.
    - Function secrets come from `.env.local` through a temp file that is always deleted.
    - Auth settings are pushed from `deploy/cloud/supabase/config.jsonc`: sign-up off, 6-digit OTP, localhost redirects. Only auth is declared, so local-only pooler and storage settings never reach production. MFA stays on.
    - `make cloud-deploy` repeats all of the above.
    - Vault, pg_net and the per-project `ds_*` schemas work on Free unchanged.
  - Seed: `scripts/with-cloud-env.sh` builds the URL, keys and pooler DB URL in memory, so nothing is written.
    - Users, 11 tables and approved dictionaries (profiled with Gemini) are loaded.
    - `npm run seed:reports` adds 4 saved reports.
    - The admin gets a private `DEMO_OWNER_PASSWORD`; the README publishes only the analyst, viewer and foods password.
  - Quota:
    - New migration: `consume_ai_request` returns which limit was hit.
    - `daily_cap_reached` (429) shows its own Turkish message in console and mobile.
    - Cloud limits: 4 questions a minute per user, 60 a day per project.
  - Client config: `apps/console/.env.cloud` and `apps/mobile/config/cloud.json` hold the URL and publishable key only.
    - Run with `npm run console:cloud` (launcher `scripts/dev-cloud.mjs`, because Next rejects `--env-file` in `NODE_OPTIONS`) or `make mobile-cloud`.
    - `.gitleaks.toml` allows only `sb_publishable_` in those two files, for the generic-api-key rule. A fake `sb_secret_` in either file is still reported.
  - README: "Quickstart (no setup)" first, then local mode; DEMO.md and SECURITY_MODEL.md updated.
  - Verify:
    - Fresh GitHub clone in a temp folder, with `docker` and `supabase` shimmed to fail on PATH (no calls made): `npm install`, then `npm run console:cloud`. The analyst's question returned a 10-row report in the console with analysis (Realtime steps 12/12). foods sees only Fresh Foods and 0 Neko Parts reports. The public password is rejected for admin.
    - Docker itself kept running because another of the owner's projects runs on it.
    - `make mobile-e2e-cloud`: 8/8 checkpoints on the iOS Simulator against the cloud, including sign-in, the saved-report library, rerun and PDF.
    - A production console build from the clone has 0 copies of the cloud secret key, Gemini key or caller secret, and 0 `sb_secret_` strings.
    - gitleaks clean.
    - Cloud Security Advisor: 0 ERROR. The WARNs are the RLS helper functions (`authenticated` must execute them), Supabase's own `rls_auto_enable`, and leaked-password protection (a paid feature). All are documented.
    - `make test` green.
  Update 2026-12-09 (owner request): there is no longer a per-project cap or a 4-a-minute limit.
  - The first 20 questions a day, across all projects (`AI_SMART_DAILY_BUDGET`, table `ai_smart_budget`, Istanbul days), use the smart model. Later questions run on the fast model instead of being blocked. Gemini's own daily-quota error still switches to the fast model at once.
  - The per-user limit is back at its default of 10 a minute, as spam protection. The `daily_cap_reached` code was removed.
  - `report.create`/`report.refine` audit rows record the tier used (`details.model`).
  - Verified on the cloud: one question from Neko Parts and one from Fresh Foods → shared counter 0→2, model `smart`. With the counter at 20 → the question succeeded on `fast` and the counter stayed at 20 (then reset to the real 2).

---

## Part C — Manual steps (human, during or after the run)

  Update 2026-12-09 (public share):
  - Demo passwords are locked in the database (`demo_passwords_locked` + a trigger on `auth.users`, pgTAP 4 checks). The seed lifts the lock only while it sets the passwords. Verified on the cloud: a changed password is ignored and the published one still works.
  - README rewritten for the public repo: what the app does, running the apps locally against the live backend, demo users with passwords, a 10-step test checklist, the developer setup, and console screenshots (taken with headless Chrome against the cloud).
  Fix 2026-12-09 (owner report: a question waited 10+ minutes):
  - Cause: the smart model (`gemini-3.8-flash`) was overloaded. A call waited 90 s and was retried on the same model, the Edge Runtime stopped the job at its 150 s wall clock (`WallClockTime` in the logs), and the run stayed `running` forever.
  - Fixes:
    - A job time budget (`JOB_DEADLINE_MS`, 120 s): each model call's timeout is cut to the time left, and no call or retry starts past it.
    - Per-call timeout 30 s.
    - A timeout or 503 on the smart model moves the call to the fast model at once, and the smart model is skipped for 3 minutes.
    - Up to 4 attempts. A used-up daily quota without a fallback fails at once.
    - Safety net: pg_cron `expire-stale-report-runs` runs every minute and fails runs older than 4 minutes, audited as `report.failed` with reason `timeout`. Realtime updates the waiting screen.
    - Mobile shows the Turkish failure message instead of the server's English error text.
  - Verified on the cloud: the stuck run was closed by the cron job. The same question then succeeded in 35 s (smart timed out, fast answered). The next two questions took 5.0 s and 3.5 s.
  - Tests: pgTAP 92, Deno 177, mobile 46.
- [x] **M08 — n8n fallback (only if T37 is blocked)** — not needed: T37 imports and publishes everything automatically.
  The agent normally automates the owner account, SMTP credential and workflow activation. Only if T37 is marked `[!]`, do the steps below (the owner account already exists: sign in with the email and password from setup).
  1. Open http://localhost:5678 and sign in with the owner email and password.
  2. Credentials → New → SMTP. Name: `Mailpit SMTP`. Host: `mailpit`, port `1025`, no SSL, no auth.
  3. Run `make n8n-import`, open each workflow, select the credential if asked, activate WF-01, WF-02, WF-03.
  4. Tell the agent "M08 done" (or restart it with the kickoff message) so it can finish T37.

- [ ] **M09 — GitHub settings**
  1. Settings → Code security: enable Dependabot alerts and security updates, secret scanning.
  2. Settings → Branches: protect `main` (require PR and the CI checks to pass).
  3. Optional: add `GEMINI_API_KEY` as a repository secret so CI runs evals.

- [ ] **M10 — Final review and demo rehearsal**
  1. Follow `docs/DEMO.md` once end to end on your Mac.
  2. Record a 2–3 minute screen video as a backup for the interview.
  3. Check `evals/report.md` and the Scorecard result.

- [x] **M11 — Supabase Cloud project** (needed for T42; can be done any time)
  1. Sign up at https://supabase.com (GitHub login is fine) and create a project on the Free plan: name `nekoinsight`, region close to Turkey (e.g. Frankfurt), save the database password.
  2. In the repo root run `supabase login` (opens the browser once).
  3. Add to `.env.local`: `SUPABASE_PROJECT_REF=<ref from the project URL>` and `SUPABASE_DB_PASSWORD=<database password>`.
  Done: 2026-12-09 — project `NekoInsight`, ref `jrojhqdpyjbwxgpjlkbw`, eu-central-1 (an earlier Singapore project was deleted). CLI logged in; repo linked; DB password verified with a read-only `migration list`.
