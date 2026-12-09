-- Read models for n8n: weekly digest per org and security alert details, secret key only.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

-- Keep the alert trigger quiet: no webhook settings in this transaction.
delete from vault.secrets where name in ('n8n_webhook_url', 'n8n_webhook_token');

insert into auth.users (id, email) values
  ('00000011-0000-0000-0000-000000000001', 'owner@d.local'),
  ('00000011-0000-0000-0000-000000000002', 'admin@d.local'),
  ('00000011-0000-0000-0000-000000000003', 'member@d.local'),
  ('00000011-0000-0000-0000-000000000004', 'gone@d.local');
insert into public.organizations (id, name) values ('00000011-0000-0000-0000-0000000000dd', 'Org D');
insert into public.profiles (id, org_id, email, org_role, is_active) values
  ('00000011-0000-0000-0000-000000000001', '00000011-0000-0000-0000-0000000000dd', 'owner@d.local', 'owner', true),
  ('00000011-0000-0000-0000-000000000002', '00000011-0000-0000-0000-0000000000dd', 'admin@d.local', 'admin', true),
  ('00000011-0000-0000-0000-000000000003', '00000011-0000-0000-0000-0000000000dd', 'member@d.local', 'member', true),
  ('00000011-0000-0000-0000-000000000004', '00000011-0000-0000-0000-0000000000dd', 'gone@d.local', 'admin', false);
insert into public.projects (id, org_id, name) values
  ('d1000011-0000-0000-0000-000000000001', '00000011-0000-0000-0000-0000000000dd', 'PD');

select public.log_event('report.create', 'report', 'r1', 'd1000011-0000-0000-0000-000000000001', '{}', '00000011-0000-0000-0000-000000000003');
select public.log_event('report.export', 'report', 'r1', 'd1000011-0000-0000-0000-000000000001', '{}', '00000011-0000-0000-0000-000000000003');
select public.log_event('report.export', 'report', 'r1', 'd1000011-0000-0000-0000-000000000001', '{}', '00000011-0000-0000-0000-000000000002');
insert into public.project_members (project_id, user_id, role)
values ('d1000011-0000-0000-0000-000000000001', '00000011-0000-0000-0000-000000000003', 'project_admin');

select is(
  (select admin_emails from public.weekly_digest(7) where org_id = '00000011-0000-0000-0000-0000000000dd'),
  array['admin@d.local', 'owner@d.local'],
  'the digest goes to active owners and admins'
);
select is(
  (select summary - 'topReports' - 'runs' - 'failedRuns' - 'llmTokens' - 'permissionDenied'
   from public.weekly_digest(7) where org_id = '00000011-0000-0000-0000-0000000000dd'),
  '{"reportsCreated": 1, "exports": 2, "largeExports": 0, "activeUsers": 2}'::jsonb,
  'the digest counts creations, exports and distinct active users of the org'
);

select is(
  (select row(kind, project_name, subject_email, admin_emails)::text
   from public.security_alert_details((select max(id) from public.audit_log where action = 'member.project_role_insert'))),
  row('project_admin_granted', 'PD', 'member@d.local', array['admin@d.local', 'owner@d.local'])::text,
  'alert details name the project, the promoted user and the recipients'
);
select is(
  (select count(*) from public.security_alert_details((select max(id) from public.audit_log where action = 'report.export'))),
  0::bigint,
  'an ordinary event has no alert details'
);

select ok(not has_function_privilege('authenticated', 'public.weekly_digest(integer)', 'execute'), 'users cannot read the digest');
select ok(not has_function_privilege('anon', 'public.security_alert_details(bigint)', 'execute'), 'anon cannot read alert details');
select ok(has_function_privilege('service_role', 'public.security_alert_details(bigint)', 'execute'), 'the secret key can read alert details');
select ok(not has_function_privilege('authenticated', 'private.org_admin_emails(uuid)', 'execute'), 'the recipient helper is private');

select * from finish();
rollback;
