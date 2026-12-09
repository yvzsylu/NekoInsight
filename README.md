# NekoInsight

[![CI](https://github.com/yvzsylu/NekoInsight/actions/workflows/ci.yml/badge.svg)](https://github.com/yvzsylu/NekoInsight/actions/workflows/ci.yml)
[![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/yvzsylu/NekoInsight/badge)](https://scorecard.dev/viewer/?uri=github.com/yvzsylu/NekoInsight)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**An AI-native reporting specialist for companies.** Ask your company's data a question in Turkish, typed or spoken, and get a finished report in seconds.

## What it does

A manager writes or says what they need, for example _"Son üç ayda satışı en çok düşen 10 bayiyi şehirleriyle göster"_. NekoInsight then:

1. **Understands the question** against the project's approved data dictionary (tables, columns, metrics, business terms).
2. **Plans a report** and writes read-only SQL for each part. Every query is checked by a SQL guard and runs in a read-only transaction on that project's data only.
3. **Shows every step live**: understanding → planning → SQL check → run → analysis.
4. **Returns a report**: KPI cards, charts and tables, a written analysis, the assumptions it made, and suggestions for the next question. **"Yapay zekâ ne yaptı?"** shows the plan, the SQL and the timings.
5. **Refines in plain language.** For example, "sadece İzmir ve Ankara olsun, grafik bar olsun" creates a new version. Every version stays in the history and can be restored.

Around that core:

- **Reports**: save, rerun, print or save as PDF, download tables as CSV, schedule weekly or monthly emails.
- **Roles and tenancy**: org owner/admin, project admin, analyst and viewer. A project's users never see another project. Sensitive columns are hidden from non-admins.
- **Data onboarding (admins)**: upload CSV files or connect an external PostgreSQL database read-only. AI profiles the data and suggests a dictionary, which an admin approves.
- **Audit**: every question, SQL run, refinement, export and permission change is in an append-only audit log, which admins can filter and export.
- **Email automation (n8n)**: scheduled reports, a weekly admin digest, and instant security alerts (large exports, new admins, new external sources, bursts of permission denials).
- **Two clients**: a web console (Next.js) and a mobile app (Flutter, with voice input and PDF sharing). Both use Turkish UI text.

| Console: ask | Console: report | Console: audit |
| --- | --- | --- |
| ![Ask page with suggested questions](docs/screenshots/console-ask.png) | ![Report with assumptions and table](docs/screenshots/console-report.png) | ![Audit log](docs/screenshots/console-audit.png) |

| Mobile: live steps | Mobile: report | Scheduled report email |
| --- | --- | --- |
| ![Live step timeline](docs/screenshots/mobile-timeline.png) | ![Report with KPI and chart](docs/screenshots/mobile-report.png) | ![WF-01 email](docs/screenshots/email-scheduled-report.png) |

## Contents

- [Run it on your machine](#run-it-on-your-machine)
- [Demo users and passwords](#demo-users-and-passwords)
- [What to test](#what-to-test)
- [Architecture](#architecture)
- [Developer setup: full local stack](#developer-setup-full-local-stack)
- [Automated tests and commands](#automated-tests-and-commands)
- [Automation (n8n and Mailpit)](#automation-n8n-and-mailpit)
- [Security](#security)
- [Quality and repo health](#quality-and-repo-health)
- [Eval results](#eval-results)
- Demo script and 30 example questions: [`docs/DEMO.md`](docs/DEMO.md)

## Run it on your machine

The console and the mobile app run on your computer and connect to the live demo backend on Supabase Cloud. The backend holds the database, the AI functions and the demo data. You don't need Docker, a database or a Gemini key.

**Needs:** Git, Node.js 24+ and npm. For mobile you also need Flutter 3.47+ with Xcode (iOS Simulator) or Android Studio (Android emulator).

### Web console

```bash
git clone https://github.com/yvzsylu/NekoInsight.git
cd NekoInsight
npm install
npm run console:cloud        # or: make console-cloud
```

Open **http://localhost:3000** and sign in with one of the [demo users](#demo-users-and-passwords).

### Mobile app

Start an iOS Simulator or an Android emulator, then:

```bash
cd apps/mobile
flutter pub get
flutter run --dart-define-from-file=config/cloud.json    # or, from the repo root: make mobile-cloud
```

In Xcode 27 the simulator window is the **DeviceHub** app (`Xcode.app/Contents/Applications/DeviceHub.app`). If the Mac keyboard or clipboard doesn't reach the simulator, restart it with `xcrun simctl shutdown booted && xcrun simctl boot <device>`.

### How the shared demo works

- **Keys in the repo.** Only the cloud project's URL and **publishable** key are committed (`apps/console/.env.cloud`, `apps/mobile/config/cloud.json`). They are public by design: RLS and the Edge Functions decide what each user can see. The Gemini key and every other secret stay in the cloud project.
- **AI quota and speed.** The first 20 questions of the day, across all projects, use the smart Gemini model. After that, questions run on the fast (Flash-Lite) model, so nothing is blocked.
- **Slow or overloaded AI.** If the smart model doesn't answer within 30 seconds or reports high demand, the question moves to the fast model, and the next few minutes of questions start there. A report always ends within about 2 minutes, with a result or a clear error. It never waits forever. The only hard limit is spam protection: 10 AI requests a minute per user.
- **Accounts.** Sign-up is closed; only the demo users below can sign in. Their passwords are locked in the database, so changing one has no effect and nobody can lock the others out.
- **Not in the cloud demo.** Emails from n8n (scheduled reports, digest, alerts) run only in the [full local stack](#developer-setup-full-local-stack).
- **Pausing.** The backend is on the Supabase Free plan, which **pauses after 7 days without activity**. If sign-in fails with a network error, ask the repo owner to restore it.

## Demo users and passwords

| User | Password | Who | Role | Can do |
| --- | --- | --- | --- | --- |
| `analyst@demo.local` | `NekoInsight-Demo-2026` | Mert Kaya | Neko Parts: analyst | Ask, refine, save, schedule, export |
| `viewer@demo.local` | `NekoInsight-Demo-2026` | Selin Aydın | Neko Parts: viewer | Read and rerun saved reports; cannot ask; sensitive columns hidden |
| `foods@demo.local` | `NekoInsight-Demo-2026` | Can Yıldız | Fresh Foods: analyst | Same as analyst, but only in Fresh Foods; Neko Parts does not exist for this user |
| `admin@demo.local` | not shared on the cloud demo | Ayşe Demir | Org owner | Members, roles, data onboarding, audit, digests and alerts. Use it in the [full local stack](#developer-setup-full-local-stack), where it signs in with your own `DEMO_PASSWORD` |

There are two demo projects:

- **Neko Parts**: automotive spare-parts distribution (dealers, orders, returns, lost demand, stock, balances).
- **Fresh Foods**: food wholesale (stores, sales, waste).

Both contain planted insights, listed in [`datasets/README.md`](datasets/README.md). Real (non-demo) users sign in with an email code, and org admins also need TOTP MFA.

## What to test

Sign in to the console (or the mobile app) and work through these. Ready-to-paste questions are in [`docs/DEMO.md`](docs/DEMO.md#example-questions).

| # | Sign in as | Do this | You should see |
| --- | --- | --- | --- |
| 1 | analyst | **Sor** → ask _"Son üç ayda satışı en çok düşen 10 bayiyi şehirleriyle göster, düşüşün hangi ürün gruplarından geldiğini de ekle."_ | The step timeline runs live, then a report with a table/chart and a written analysis. Three İzmir dealers dropped by about 35%: this is the planted insight |
| 2 | analyst | In the report, open **"Yapay zekâ ne yaptı?"** | The plan, the checked SQL, the assumptions and the timings |
| 3 | analyst | Type in the box at the bottom: _"Sadece İzmir ve Ankara olsun, grafik bar olsun."_ | Version 2 with only those cities, a bar chart and a change summary |
| 4 | analyst | Click a suggestion chip, then **Sürümler** → restore version 2 | Version 3 appears, then a new version with the v2 content; nothing is lost |
| 5 | analyst | **Kaydet**, **Zamanla**, **Yazdır / PDF**, the CSV download on a table | The report is saved and appears under **Raporlar**. A schedule is created (its email is sent only in the local stack). A PDF and a CSV are produced |
| 6 | analyst | **Raporlar** → search, **Geçmişim**, **Yeniden çalıştır** | Saved reports and your own history; a rerun returns fresh numbers |
| 7 | viewer | Open a saved report and rerun it; look for **Sor** | Rerun works; there is no **Sor** and no refine box |
| 8 | foods | Ask _"Son 6 ayda en çok fire veren 10 mağaza hangileri?"_; try a Neko Parts report URL | A Fresh Foods report. Neko Parts is not listed and its URLs show "not found" |
| 9 | analyst (mobile) | Tap the microphone on **Sor** and speak a question; open the report; menu → **PDF olarak paylaş** | Voice-to-text, the same live steps, a mobile report and the share sheet with a PDF |
| 10 | analyst (mobile) | **Raporlar → Geçmişim**, open a saved report, **Yeniden çalıştır** | History, saved reports and reruns work the same as on the web |

Admin screens (**Veri**, **Üyeler**, **Denetim**) and the email workflows are covered in [`docs/DEMO.md`](docs/DEMO.md). Try them in the full local stack.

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

Repository layout:

| Folder | What is in it |
| --- | --- |
| `apps/console` | Next.js web console |
| `apps/mobile` | Flutter app |
| `supabase` | Migrations, pgTAP tests, Edge Functions (`functions/`) |
| `automation/n8n` | n8n workflows (JSON), Docker Compose, import script |
| `evals` | NL→SQL golden questions and the eval runner |
| `datasets`, `tools` | Demo data generator, seed tool, design-token generator |
| `design` | Design tokens (`tokens.json`), shared by the console and mobile |
| `docs` | Product brief, demo guide, security model, screenshots |

## Developer setup: full local stack

Everything runs on your machine: Supabase in Docker, Edge Functions, n8n and Mailpit. Use this to work on the code, to run the automated tests, or to try the admin screens and the email workflows.

**Needs:** Docker (8 GB), Node 24+, Deno 2, the Supabase CLI, `make`, and Flutter 3.47+ for mobile. You also need a Gemini API key ([Google AI Studio](https://aistudio.google.com/apikey)); without one, set `LLM_PROVIDER=mock`.

```bash
git clone https://github.com/yvzsylu/NekoInsight.git && cd NekoInsight
cp .env.example .env.local    # fill it in (see below); never commit it
npm ci                        # console, seed, datagen and token workspaces
make up                       # Supabase + Edge Functions + n8n + Mailpit (writes all env files)
make reset                    # fresh database: migrations + seed.sql (+ Vault settings)
make seed                     # demo users, memberships and two demo datasets
make n8n-import               # n8n credentials + WF-01/02/03, published
make console                  # http://localhost:3000 against the local stack
make mobile                   # iOS Simulator (make mobile-android for the emulator)
```

`make up` does two things:

- It copies `.env.local` into `supabase/functions/.env` and `automation/n8n/.env` (`make env`).
- It writes the console's `.env.local` and the mobile `config/local*.json` with the local URL and publishable key.

Locally, all four demo users, including `admin@demo.local`, sign in with your `DEMO_PASSWORD`. What goes into `.env.local`:

| Key | Value |
| --- | --- |
| `GEMINI_API_KEY`, `GEMINI_MODEL_SMART`, `GEMINI_MODEL_FAST` | Your key and two model IDs, e.g. a Flash model for planning and a Flash-Lite model for fast steps |
| `LLM_PROVIDER` | `gemini` (or `mock`) |
| `DEMO_PASSWORD` | Password for the seeded demo users |
| `N8N_WEBHOOK_TOKEN`, `N8N_CALLER_SECRET`, `N8N_ENCRYPTION_KEY` | Each from `openssl rand -hex 32` |
| `N8N_OWNER_EMAIL`, `N8N_OWNER_FIRST_NAME`, `N8N_OWNER_LAST_NAME` | Your n8n login |
| `N8N_OWNER_PASSWORD_HASH` | `htpasswd -bnBC 10 "" 'your-password' \| tr -d ':\n'`, single-quoted |
| `CLOUD_DEMO_PASSWORD`, `CLOUD_ADMIN_PASSWORD` | Only for the repo owner's cloud deploy |

Local URLs:

| What | URL |
| --- | --- |
| Console | http://localhost:3000 |
| Supabase API / Studio | http://127.0.0.1:54321 / http://127.0.0.1:54323 |
| Auth emails (OTP codes) | http://127.0.0.1:54324 |
| n8n / Mailpit (workflow emails) | http://localhost:5678 / http://localhost:8025 |

If `supabase start` fails to pull an image such as `postgrest:v17.1` after `supabase link`, the link pinned the cloud project's service versions in `supabase/.temp/*-version`. Delete the failing pin (e.g. `supabase/.temp/rest-version`) so the local stack uses the CLI's default.

**Cloud deploy (repo owner only).**
1. `make cloud-deploy` pushes migrations, functions, function secrets and auth settings to the linked project.
2. Then seed it with `scripts/with-cloud-env.sh npm run seed` and `scripts/with-cloud-env.sh npm run seed:reports`.

Both steps read `.env.local` and the Supabase CLI login.

## Automated tests and commands

```bash
make help              # every target
make up / down         # start / stop the whole local stack
make test              # all suites: pgTAP, Deno, evals unit, HTTP matrix, console, n8n workflows, mobile
make check             # format, lint and types before a commit
make smoke-console     # sign in as each demo user against a running console; check navigation and guards
make smoke-demo        # the 5-minute demo end to end (Gemini, n8n, Mailpit), 36 checks
make mobile-e2e        # drive the app on a booted iOS Simulator (screenshots in .tmp/mobile-e2e)
make mobile-e2e-cloud  # the same, against the live cloud backend
make eval              # NL→SQL evals against Gemini → evals/report.md
```

`make test` needs the local stack (`make up`, `make seed`). The tests use the mock LLM, so they need no Gemini key. CI runs the same suites on every push.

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
  - AI requests are rate-limited per user per minute; a daily smart-model budget moves later questions to the fast model.
- **Console.** Strict nonce-based CSP and security headers. **Mobile:** obfuscated release builds, and the app refuses a secret key.

Found a vulnerability? See [`SECURITY.md`](SECURITY.md).

## Quality and repo health

| Check | Where |
| --- | --- |
| CI on every push and PR: pgTAP (92 checks), Deno (170+ tests on a seeded stack + HTTP permission matrix), console lint/typecheck/vitest/build, n8n workflow tests, Flutter analyze/test, DB lint and security advisors | [`.github/workflows/ci.yml`](.github/workflows/ci.yml) |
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
