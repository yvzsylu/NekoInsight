## What and why

<!-- One or two sentences. Link the TASKS.md task (e.g. T14). -->

## How it was verified

- [ ] Verify commands of the task pass (paste the relevant output)
- [ ] Tests added or updated
- [ ] No new lint or type errors

## Security checklist

- [ ] No secret, Gemini key or secret Supabase key reaches a client or the repo
- [ ] New `public` tables have RLS enabled with explicit policies
- [ ] `security definer` functions set `search_path = ''` and revoke execute from `public`/`anon`
- [ ] AI-generated SQL only runs through `_shared/sql-guard` and `_shared/executor`
- [ ] Privileged actions write to `audit_log`
