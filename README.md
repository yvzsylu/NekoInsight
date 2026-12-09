# NekoInsight

[![CI](https://github.com/yvzsylu/NekoInsight/actions/workflows/ci.yml/badge.svg)](https://github.com/yvzsylu/NekoInsight/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/yvzsylu/NekoInsight/badge)](https://scorecard.dev/viewer/?uri=github.com/yvzsylu/NekoInsight)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**An AI-native reporting specialist for companies.**

- A manager describes the report they need in two or three sentences, typed or spoken.
- NekoInsight writes safe, read-only SQL, runs it on the company's own data and returns KPIs, charts, tables and a written analysis, with a live view of every step.
- If the report isn't right, the manager refines it in plain language ("sadece İzmir ve Ankara olsun, grafik bar olsun") and every version stays one tap away.
- Scheduled reports, an admin digest and security alerts arrive by email.
- Every question, query and export is audited.

| Mobile: live steps | Mobile: report | Scheduled report email |
| --- | --- | --- |
| ![Live step timeline](docs/screenshots/mobile-timeline.png) | ![Report with KPI and chart](docs/screenshots/mobile-report.png) | ![WF-01 email](docs/screenshots/email-scheduled-report.png) |

> Console screenshots: _add `docs/screenshots/console-ask.png`, `console-report.png`, `console-audit.png`._

## Contents

- [Architecture](#architecture)
- [Quickstart (no setup)](#quickstart-no-setup)
- [Local mode (full stack, 10 minutes)](#local-mode-full-stack-10-minutes)
- [Demo users](#demo-users)
- [Everyday commands](#everyday-commands)
- [Automation (n8n and Mailpit)](#automation-n8n-and-mailpit)
- [Security](#security)
- [Quality and repo health](#quality-and-repo-health)
- [Eval results](#eval-results)
- Demo script and example questions: [`docs/DEMO.md`](docs/DEMO.md)

## Architecture

```mermaid
flowchart LR
  subgraph Clients
    C[Console - Next.js]
    M[Mobile - Flutter]
  end
  subgraph Supabase
    A[Auth + MFA]
    P[(Postgres<br/>public: metadata + RLS<br/>ds_*: project data, not exposed)]
    F[Edge Functions<br/>report-agent, run-report,<br/>ingest-file, profile-source,<br/>connect-source, admin, export-report]
    S[Storage: uploads, private]
    R[Realtime: report_runs]
    V[Vault: secrets]
  end
  G[Gemini API]
  X[(External PostgreSQL<br/>read-only user)]
  N[n8n] --> MP[Mailpit]
  C & M -->|JWT| F
  C & M -->|RLS reads| P
  R --> C & M
  F --> G
  F -->|read-only txn,<br/>reader role| P
  F -->|read-only txn| X
  P -->|pg_net webhook + token| N
  N -->|secret key + caller secret| F
```

| Layer | Technology |
| --- | --- |
| Console | Next.js (App Router, TypeScript), Tailwind, shadcn/ui and 21st.dev components, Recharts, TanStack Table, next-intl (Turkish UI) |
| Mobile | Flutter, Riverpod, go_router, `supabase_flutter`, fl_chart, on-device speech to text, PDF share |
| Backend | Supabase: Postgres with RLS, Auth (OTP + TOTP MFA), Storage, Realtime, Vault, Edge Functions (Deno) |
| AI | Gemini through `_shared/llm` (model IDs from env; a mock provider for tests), structured output validated with zod |
| Automation | n8n + Mailpit in Docker; workflows live as JSON in the repo |

Clients only ever hold the Supabase URL and the **publishable** key. All AI work and privileged actions run in Edge Functions. Model SQL passes the SQL guard and runs in a read-only transaction under a reader role. Product brief: [`docs/PROJECT.md`](docs/PROJECT.md).

## Quickstart (no setup)

Try it against the shared demo backend on Supabase Cloud. You don't need Docker, a database or a Gemini key; you need Node 24+ (and Flutter 3.47+ for mobile).

```bash
git clone https://github.com/yvzsylu/NekoInsight.git && cd NekoInsight
npm install
npm run console:cloud         # http://localhost:3000 (or: make console-cloud)
```

Sign in as `analyst@demo.local` with password **`NekoInsight-Demo-2026`** and ask a question, e.g. _"Son üç ayda satışı en çok düşen 10 bayiyi şehirleriyle göster"_. `viewer@demo.local` and `foods@demo.local` use the same password (see [Demo users](#demo-users)). The org admin is not shared on the cloud demo; run local mode to try the admin screens.

Mobile (iOS Simulator or Android emulator):

```bash
cd apps/mobile && flutter run --dart-define-from-file=config/cloud.json   # or: make mobile-cloud
```

How it works:

- The repo commits only the cloud project's URL and **publishable** key: `apps/console/.env.cloud` and `apps/mobile/config/cloud.json`. Those values are public by design; RLS and the Edge Functions decide what each user can see.
- The Gemini key and every other secret stay in the cloud project's function secrets.
- Gemini quota: the first 20 questions of the day, across all projects, use the smart model; after that, questions run on the fast (Flash-Lite) model, so nothing is blocked. Questions are counted per day in Istanbul time.
- The only hard limit is spam protection: 10 AI requests a minute per user.
- Sign-up is closed, so only the seeded demo users can sign in.
- The cloud demo has no n8n or Mailpit. Scheduled emails, digests and alerts run in local mode.
- The project is on the Supabase Free plan, which **pauses after 7 days without activity**. If sign-in fails with a network error, the project is paused; the owner restores it from the Supabase dashboard.

Owner only: `make cloud-deploy` pushes migrations, functions, function secrets and auth settings to the linked project. Then `scripts/with-cloud-env.sh npm run seed` and `npm run seed:reports` seed it. Both read `.env.local` and the Supabase CLI login; see `scripts/cloud-deploy.sh`.

## Local mode (full stack, 10 minutes)

Needs: Docker (8 GB), Node 24+, Deno 2, the Supabase CLI, `make`, and for mobile Flutter 3.47+ with Xcode or the Android SDK. You also need a Gemini API key ([Google AI Studio](https://aistudio.google.com/apikey)); without one, set `LLM_PROVIDER=mock`.

```bash
git clone https://github.com/yvzsylu/NekoInsight.git && cd NekoInsight
cp .env.example .env.local    # fill it in (see below); never commit it
npm ci                        # console, seed, datagen and token workspaces
make up                       # Supabase + Edge Functions + n8n + Mailpit (writes all env files)
make reset                    # fresh database: migrations + seed.sql (+ Vault settings)
make seed                     # demo users, memberships and two demo datasets
make n8n-import               # n8n credentials + WF-01/02/03, published
make console                  # http://localhost:3000
make mobile                   # iOS Simulator (make mobile-android for the emulator)
```

`make up` copies `.env.local` into `supabase/functions/.env` and `automation/n8n/.env` (`make env`). It also writes the console's `.env.local` and the mobile `config/local*.json` with the local URL and publishable key. What goes into `.env.local`:

| Key | Value |
| --- | --- |
| `GEMINI_API_KEY`, `GEMINI_MODEL_SMART`, `GEMINI_MODEL_FAST` | Your key and two model IDs, e.g. a Flash model for planning and a Flash-Lite model for fast steps |
| `LLM_PROVIDER` | `gemini` (or `mock`) |
| `DEMO_PASSWORD` | Password for the seeded demo users |
| `N8N_WEBHOOK_TOKEN`, `N8N_CALLER_SECRET`, `N8N_ENCRYPTION_KEY` | Each from `openssl rand -hex 32` |
| `N8N_OWNER_EMAIL`, `N8N_OWNER_FIRST_NAME`, `N8N_OWNER_LAST_NAME` | Your n8n login |
| `N8N_OWNER_PASSWORD_HASH` | `htpasswd -bnBC 10 "" 'your-password' \| tr -d ':\n'`, single-quoted |

Local URLs:

| What | URL |
| --- | --- |
| Console | http://localhost:3000 |
| Supabase API / Studio | http://127.0.0.1:54321 / http://127.0.0.1:54323 |
| Auth emails (OTP codes) | http://127.0.0.1:54324 |
| n8n / Mailpit (workflow emails) | http://localhost:5678 / http://localhost:8025 |

If `supabase start` fails to pull an image such as `postgrest:v17.1` after `supabase link`, the link pinned the cloud project's service versions in `supabase/.temp/*-version`. Delete the failing pin (e.g. `supabase/.temp/rest-version`) so the local stack uses the CLI's default.

## Demo users

Locally, every demo user signs in with your `DEMO_PASSWORD`. On the cloud demo, `analyst`, `viewer` and `foods` use `NekoInsight-Demo-2026` and the admin is private. Real users sign in with an email OTP.

| User | Who | Org role | Project access | Shows |
| --- | --- | --- | --- | --- |
| `admin@demo.local` | Ayşe Demir | owner | all projects (as admin) | Members, roles, data onboarding, audit, digests and alerts |
| `analyst@demo.local` | Mert Kaya | member | Neko Parts: analyst | Ask, refine, save, schedule, export |
| `viewer@demo.local` | Selin Aydın | member | Neko Parts: viewer | Reads and reruns saved reports; cannot ask or see sensitive columns |
| `foods@demo.local` | Can Yıldız | member | Fresh Foods: analyst | Tenancy: cannot see Neko Parts at all |

The demo projects are **Neko Parts** (automotive spare-parts distribution: dealers, orders, returns, lost demand, stock, balances) and **Fresh Foods** (food wholesale: stores, sales, waste). Both contain planted insights, listed in [`datasets/README.md`](datasets/README.md).

## Everyday commands

```bash
make help          # every target
make up / down     # start / stop the whole local stack
make test          # pgTAP, Deno, evals unit, HTTP matrix, console, n8n workflows, mobile
make check         # format, lint and types before a commit
make eval          # NL→SQL evals against Gemini → evals/report.md
make mobile-e2e    # drive the app on a booted iOS Simulator (screenshots in .tmp/mobile-e2e)
```

### Keys

- The **publishable key** (`sb_publishable_…`) is the only key the console and the mobile app use.
- The **secret key** (`sb_secret_…`) is server-side only (seed scripts, n8n).
- The legacy `anon` / `service_role` keys aren't used anywhere.

The Data API exposes only `public` and `graphql_public`. Public sign-up is off: users join by invitation.

## Automation (n8n and Mailpit)

`make up` starts n8n and Mailpit. It also stores the n8n webhook URL and token in the database Vault (`make env-db`; `make reset` repeats it).

| Workflow | Trigger | What it does |
| --- | --- | --- |
| WF-01 Scheduled reports | every 15 minutes | `due_schedules` → `run-report` as the schedule owner → HTML email with the first table/chart as CSV → `mark_schedule_sent` |
| WF-02 Weekly admin digest | Monday 08:30 (Istanbul) | `weekly_digest` → usage summary to each org's owners and admins |
| WF-03 Security alerts | database webhook `POST /webhook/neko-security-alert` (header `x-neko-webhook-token`) | `security_alert_details` → immediate email to org owners and admins |

- `make n8n-import` (`automation/n8n/scripts/import.sh`) builds the credentials from `.env.local` and `supabase status`. They are never written to the repo:
  - `Mailpit SMTP`: host `mailpit`, port 1025, no TLS, no auth.
  - `NekoInsight server`: the secret key plus the `x-nekoinsight-caller` caller secret.
  - `NekoInsight webhook token`: Header Auth for WF-03.

  It then imports the workflows and publishes them.
- The database posts only `{auditId, kind}`; n8n reads the details back with the secret key.
- Each workflow's **Settings** node holds the API URL, console URL and sender; edit it when the API moves.
- Run a workflow by hand with its "Run now" trigger in the editor, or from the terminal:

  ```bash
  docker exec -u node -e N8N_RUNNERS_BROKER_PORT=5690 nekoinsight-automation-n8n-1 n8n execute --id=nekoWf01Schedule
  ```

  The separate broker port avoids a clash with the running instance.

## Security

The full threat model, with controls mapped to tests, is in [`docs/SECURITY_MODEL.md`](docs/SECURITY_MODEL.md).

- **Clients are untrusted.** They hold only the publishable key, and every table in `public` has RLS with explicit policies. Project data lives in `ds_*` schemas that the API never exposes.
- **The model is untrusted.**
  - Its SQL must parse to a single `SELECT` on the project's enabled tables, using an allow-list of functions.
  - It runs in `begin read only` under a per-project reader role, with an 8 s timeout and a 1 000-row cap.
  - Output is zod-validated, and data is never treated as instructions.
- **Least data to the model.** Per-project `llm_data_access` (`schema_only` / `aggregates` / `rows`); sensitive columns are hidden from non-admins.
- **Everything is audited.** The audit log is append-only at the database level. Large exports, admin grants, new external sources and bursts of permission denials email the admins (WF-03).
- **Identity.**
  - Real users sign in with an email OTP.
  - Org admins need TOTP MFA (`aal2`).
  - AI requests are rate-limited per user per minute and per project per day.
- **Console.** Strict nonce-based CSP and security headers. **Mobile:** obfuscated release builds, and the app refuses a secret key.

Found a vulnerability? See [`SECURITY.md`](SECURITY.md).

## Quality and repo health

| Check | Where |
| --- | --- |
| CI on every push and PR: pgTAP (80 checks), Deno (170+ tests on a seeded stack + HTTP permission matrix), console lint/typecheck/vitest/build, n8n workflow tests, Flutter analyze/test, DB lint and security advisors | [`.github/workflows/ci.yml`](.github/workflows/ci.yml) |
| Secret scanning: gitleaks in CI and as a pre-commit hook | CI `secrets` job |
| Dependency vulnerabilities: OSV-Scanner in CI; Dependabot for npm, pub and Actions | CI `deps` job, [`.github/dependabot.yml`](.github/dependabot.yml) |
| Supply chain: OpenSSF Scorecard; every action pinned to a commit SHA; least-privilege job permissions | [`.github/workflows/scorecard.yml`](.github/workflows/scorecard.yml) |
| NL→SQL accuracy: golden questions per project, scored by execution accuracy | `make eval`, [`evals/report.md`](evals/report.md) |

## Eval results

The latest run of `make eval` ([full report](evals/report.md)) used the Gemini Flash-Lite model on 40 golden questions:

| | Passed | Accuracy |
| --- | ---: | ---: |
| **All** | **36/40** | **90.0%** |
| Neko Parts | 18/20 | 90.0% |
| Fresh Foods | 18/20 | 90.0% |
| easy / medium / hard | 14/14 · 15/16 · 7/10 | 100% · 93.8% · 70% |

- Median time per question was 1.8 s (p90 4.8 s).
- A question passes when one block of the generated report returns the same result set as the expected SQL.

## License

MIT — see [`LICENSE`](LICENSE). Security reports: see [`SECURITY.md`](SECURITY.md).
