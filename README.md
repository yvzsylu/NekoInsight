# NekoInsight

AI-native reporting specialist for companies. A manager describes the report
they need in two or three sentences (typed or spoken); NekoInsight writes safe
read-only SQL, runs it on the company's own data and returns tables, charts and
a written analysis. If the report is not right, the manager refines it in plain
language until it is.

> Work in progress. The full quickstart, architecture and demo guide are added
> as the build progresses (see `TASKS.md`). Product brief: `docs/PROJECT.md`.

## Local setup (preview)

```bash
cp .env.example .env.local   # fill in the values (never commit this file)
make env                     # writes supabase/functions/.env and automation/n8n/.env
make up                      # Supabase, Edge Functions, n8n and Mailpit
```

### Local Supabase

`supabase start` (or `make up`) runs the stack in Docker. `supabase status` prints the
URLs and keys:

| What | Local URL |
| --- | --- |
| API (REST, Auth, Storage, Functions) | http://127.0.0.1:54321 |
| Studio | http://127.0.0.1:54323 |
| Supabase's own mail catcher (auth emails, OTP codes) | http://127.0.0.1:54324 |
| Postgres | `postgresql://postgres:…@127.0.0.1:54322/postgres` |

Keys (never committed; copy them from `supabase status` when needed):

- **Publishable key** (`sb_publishable_…`): the only key the console and the mobile app use.
- **Secret key** (`sb_secret_…`): server-side only (seed scripts, n8n). Never put it in a client.
- The legacy `anon` / `service_role` JWT keys are not used anywhere.

The Data API exposes only `public` and `graphql_public`. Project data lives in `ds_*`
schemas that are never exposed. Public sign-up is off: users join by invitation, and the
demo users come from `make seed`.

### Automation (n8n and Mailpit)

`make up` starts n8n (http://localhost:5678, owner account from `.env.local`) and Mailpit (http://localhost:8025, catches every email) and stores the n8n webhook URL and token in the database Vault (`make env-db`).

```bash
make n8n-import    # imports credentials + workflows from automation/n8n and publishes them
```

| Workflow | Trigger | What it does |
| --- | --- | --- |
| WF-01 Scheduled reports | every 15 minutes | `due_schedules` → `run-report` as the schedule owner → HTML email with the first table/chart as CSV → `mark_schedule_sent` |
| WF-02 Weekly admin digest | Monday 08:30 (Istanbul) | `weekly_digest` → usage summary to each org's owners and admins |
| WF-03 Security alerts | database webhook `POST /webhook/neko-security-alert` (header `x-neko-webhook-token`) | `security_alert_details` → immediate email to org owners and admins |

- Credentials are built by `automation/n8n/scripts/import.sh` from `.env.local` and `supabase status` and are never written to the repo:
  - `Mailpit SMTP`: host `mailpit`, port 1025, no TLS, no auth.
  - `NekoInsight server`: the secret key plus the `x-nekoinsight-caller` caller secret.
  - `NekoInsight webhook token`: Header Auth for WF-03.
- The database posts only `{auditId, kind}`; n8n reads the details back with the secret key.
- Each workflow's **Settings** node holds the API URL, console URL and sender. Change it there when the API moves.
- Run a workflow by hand with the "Run now" trigger in the editor, or:

  ```bash
  docker exec -u node -e N8N_RUNNERS_BROKER_PORT=5690 nekoinsight-automation-n8n-1 n8n execute --id=nekoWf01Schedule
  ```

  The separate broker port avoids a clash with the running instance.

## License

MIT — see `LICENSE`. Security reports: see `SECURITY.md`.
