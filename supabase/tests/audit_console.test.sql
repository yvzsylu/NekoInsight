-- Activity counts follow RLS; audit exports are restricted to admins and logged.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into auth.users (id, email) values
  ('0000000f-0000-0000-0000-000000000001', 'owner@f.local'),
  ('0000000f-0000-0000-0000-000000000002', 'analyst@f.local'),
  ('0000000f-0000-0000-0000-000000000003', 'padmin@f.local');
insert into public.organizations (id, name) values ('0000000f-0000-0000-0000-00000000000f', 'Org F');
insert into public.profiles (id, org_id, email, org_role) values
  ('0000000f-0000-0000-0000-000000000001', '0000000f-0000-0000-0000-00000000000f', 'owner@f.local', 'owner'),
  ('0000000f-0000-0000-0000-000000000002', '0000000f-0000-0000-0000-00000000000f', 'analyst@f.local', 'member'),
  ('0000000f-0000-0000-0000-000000000003', '0000000f-0000-0000-0000-00000000000f', 'padmin@f.local', 'member');
insert into public.projects (id, org_id, name) values
  ('f1000000-0000-0000-0000-000000000001', '0000000f-0000-0000-0000-00000000000f', 'PF1'),
  ('f2000000-0000-0000-0000-000000000002', '0000000f-0000-0000-0000-00000000000f', 'PF2');
insert into public.project_members (project_id, user_id, role) values
  ('f1000000-0000-0000-0000-000000000001', '0000000f-0000-0000-0000-000000000002', 'analyst'),
  ('f1000000-0000-0000-0000-000000000001', '0000000f-0000-0000-0000-000000000003', 'project_admin');

select public.log_event('report.create', 'report', 'r1', 'f1000000-0000-0000-0000-000000000001', '{}', '0000000f-0000-0000-0000-000000000002');
select public.log_event('report.refine', 'report', 'r1', 'f1000000-0000-0000-0000-000000000001', '{}', '0000000f-0000-0000-0000-000000000002');
select public.log_event('report.revert', 'report', 'r1', 'f1000000-0000-0000-0000-000000000001', '{}', '0000000f-0000-0000-0000-000000000002');
select public.log_event('report.export', 'report', 'r1', 'f1000000-0000-0000-0000-000000000001', '{}', '0000000f-0000-0000-0000-000000000002');
select public.log_event('report.run', 'report', 'r2', 'f2000000-0000-0000-0000-000000000002', '{}', '0000000f-0000-0000-0000-000000000002');
-- A delivery has no actor; the recipient is details.ownerId.
insert into public.audit_log (actor_id, org_id, project_id, action, entity, entity_id, details) values
  (null, '0000000f-0000-0000-0000-00000000000f', 'f1000000-0000-0000-0000-000000000001', 'schedule.delivered',
   'report_schedule', 's1', '{"ownerId": "0000000f-0000-0000-0000-000000000002"}');

-- The org owner sees everything in the org.
select set_config('request.jwt.claims', '{"sub":"0000000f-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', true);
set local role authenticated;
select results_eq(
  $$ select created, runs, refined, exported, received from public.audit_activity(now() - interval '1 hour', now() + interval '1 hour')
     where user_id = '0000000f-0000-0000-0000-000000000002' $$,
  $$ values (1::bigint, 1::bigint, 2::bigint, 1::bigint, 1::bigint) $$,
  'owner: created, runs, refined (refine + revert), exported and received are counted');
select results_eq(
  $$ select runs from public.audit_activity(now() - interval '1 hour', now() + interval '1 hour', 'f1000000-0000-0000-0000-000000000001')
     where user_id = '0000000f-0000-0000-0000-000000000002' $$,
  $$ values (0::bigint) $$,
  'the project filter excludes the run in the other project');
select lives_ok($$ select public.record_audit_export(null, '{"action":"report.create"}', 6) $$, 'org admins can export the audit log');
reset role;

-- The project admin of PF1 only sees PF1 rows.
select set_config('request.jwt.claims', '{"sub":"0000000f-0000-0000-0000-000000000003","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select results_eq(
  $$ select runs, received from public.audit_activity(now() - interval '1 hour', now() + interval '1 hour')
     where user_id = '0000000f-0000-0000-0000-000000000002' $$,
  $$ values (0::bigint, 1::bigint) $$,
  'project admin: RLS hides the other project''s run');
select lives_ok($$ select public.record_audit_export('f1000000-0000-0000-0000-000000000001', '{}', 5) $$,
  'project admins can export their project');
select throws_ok($$ select public.record_audit_export('f2000000-0000-0000-0000-000000000002', '{}', 5) $$, '42501', null,
  'project admins cannot export other projects');
reset role;

select is(
  (select count(*)::int from public.audit_log where action = 'audit.export'
     and actor_id in ('0000000f-0000-0000-0000-000000000001', '0000000f-0000-0000-0000-000000000003')),
  2, 'each export is in the audit log with its actor');

select * from finish();
rollback;
