# Security Policy

## Reporting a vulnerability

Please **do not** open a public issue for security problems.

Report privately through GitHub: open the repository's **Security** tab →
**Report a vulnerability** (GitHub private vulnerability reporting). Include:

- what is affected (console, mobile app, Edge Function, database policy, workflow),
- steps to reproduce or a proof of concept,
- the impact you expect.

You will get an acknowledgement within 3 working days and a status update at
least every 7 days until the issue is resolved. Please give us a reasonable
time to fix the issue before any public disclosure.

## Scope

In scope: everything in this repository, including Row Level Security
policies, the SQL guard, Edge Functions and the n8n workflows.

Out of scope: the shared demo deployment's availability (it runs on free
tiers and may be paused or rate-limited) and findings that require a leaked
secret key.

## Supported versions

Only the latest commit on `main` is supported.
