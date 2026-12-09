-- Runs whose worker died are failed by the every-minute safety net.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values ('0000000e-0000-0000-0000-000000000001', 'e@e.local');
insert into public.organizations (id, name) values ('0000000e-0000-0000-0000-00000000000e', 'Org E');
insert into public.profiles (id, org_id, email, org_role)
values ('0000000e-0000-0000-0000-000000000001', '0000000e-0000-0000-0000-00000000000e', 'e@e.local', 'owner');
insert into public.projects (id, org_id, name) values ('e1000000-0000-0000-0000-000000000001', '0000000e-0000-0000-0000-00000000000e', 'PE');
insert into public.reports (id, project_id, owner_id, title)
values ('e2000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000001', '0000000e-0000-0000-0000-000000000001', 'R');
insert into public.report_versions (report_id, version, instruction, spec, created_by)
values ('e2000000-0000-0000-0000-000000000001', 1, 'q', '{}'::jsonb, '0000000e-0000-0000-0000-000000000001');
insert into public.report_runs (id, report_id, version, triggered_by, triggered_by_user, status, steps, created_at) values
  ('e3000000-0000-0000-0000-000000000001', 'e2000000-0000-0000-0000-000000000001', 1, 'user',
   '0000000e-0000-0000-0000-000000000001', 'running',
   '[{"key": "understand", "status": "done"}, {"key": "plan", "status": "running"}]', now() - interval '10 minutes'),
  ('e3000000-0000-0000-0000-000000000002', 'e2000000-0000-0000-0000-000000000001', 1, 'user',
   '0000000e-0000-0000-0000-000000000001', 'running', '[]', now() - interval '1 minute');

select is(private.expire_stale_runs(), 1, 'one stale run is expired');
select is((select status::text from public.report_runs where id = 'e3000000-0000-0000-0000-000000000001'),
  'failed', 'the stale run is failed');
select is((select steps -> 1 ->> 'status' from public.report_runs where id = 'e3000000-0000-0000-0000-000000000001'),
  'failed', 'its unfinished step is failed; finished steps stay done');
select is((select status::text from public.report_runs where id = 'e3000000-0000-0000-0000-000000000002'),
  'running', 'a run still within its time is left alone');
select is((select details ->> 'reason' from public.audit_log where entity_id = 'e2000000-0000-0000-0000-000000000001' and action = 'report.failed'),
  'timeout', 'the expiry is audited');
select is((select count(*)::int from cron.job where jobname = 'expire-stale-report-runs' and schedule = '* * * * *'),
  1, 'the safety net runs every minute');

select * from finish();
rollback;
