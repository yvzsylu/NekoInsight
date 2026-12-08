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

## License

MIT — see `LICENSE`. Security reports: see `SECURITY.md`.
