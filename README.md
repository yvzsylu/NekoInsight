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

Supabase keys are printed by `supabase status`. They are never committed.

## License

MIT — see `LICENSE`. Security reports: see `SECURITY.md`.
