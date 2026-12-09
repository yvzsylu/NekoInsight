-- Sensitive audit events are posted to n8n (WF-03) with an ID-only payload and the Vault token.
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

-- Use test webhook settings for this transaction only.
delete from vault.secrets where name in ('n8n_webhook_url', 'n8n_webhook_token');
select vault.create_secret('http://pgtap.invalid/webhook', 'n8n_webhook_url');
select vault.create_secret('test-token-0123456789abcdef0123456789', 'n8n_webhook_token');

create temp table sent as select 0::bigint as last_id;
create function pg_temp.new_requests() returns setof net.http_request_queue language sql as $$
  select q.* from net.http_request_queue q
  where q.url = 'http://pgtap.invalid/webhook/neko-security-alert'
    and q.id > (select last_id from sent) order by q.id;
$$;
create function pg_temp.mark() returns void language sql as $$
  update sent set last_id = coalesce((select max(id) from net.http_request_queue), 0);
$$;

insert into auth.users (id, email) values
  ('00000010-0000-0000-0000-000000000001', 'owner@w.local'),
  ('00000010-0000-0000-0000-000000000002', 'member@w.local');
insert into public.organizations (id, name) values ('00000010-0000-0000-0000-0000000000aa', 'Org W');
insert into public.profiles (id, org_id, email, org_role) values
  ('00000010-0000-0000-0000-000000000001', '00000010-0000-0000-0000-0000000000aa', 'owner@w.local', 'owner'),
  ('00000010-0000-0000-0000-000000000002', '00000010-0000-0000-0000-0000000000aa', 'member@w.local', 'member');
insert into public.projects (id, org_id, name) values
  ('a1000010-0000-0000-0000-000000000001', '00000010-0000-0000-0000-0000000000aa', 'PW');

select pg_temp.mark();
insert into public.project_members (project_id, user_id, role)
values ('a1000010-0000-0000-0000-000000000001', '00000010-0000-0000-0000-000000000002', 'viewer');
select is((select count(*) from pg_temp.new_requests()), 0::bigint, 'a viewer grant is not an alert');

update public.project_members set role = 'project_admin'
where project_id = 'a1000010-0000-0000-0000-000000000001' and user_id = '00000010-0000-0000-0000-000000000002';
select is(
  (select convert_from(body, 'utf8')::jsonb - 'auditId' from pg_temp.new_requests()),
  '{"kind": "project_admin_granted"}'::jsonb,
  'promoting to project admin posts one alert with only the audit id and kind'
);
select ok(
  (select (convert_from(body, 'utf8')::jsonb ->> 'auditId')::bigint
     = (select max(id) from public.audit_log where action = 'member.project_role_update')
   from pg_temp.new_requests()),
  'the payload points at the audit row'
);
select is(
  (select headers ->> 'x-neko-webhook-token' from pg_temp.new_requests()),
  'test-token-0123456789abcdef0123456789',
  'the request carries the Vault token header'
);

select pg_temp.mark();
update public.profiles set org_role = 'admin' where id = '00000010-0000-0000-0000-000000000002';
select is(
  (select array_agg(convert_from(body, 'utf8')::jsonb ->> 'kind') from pg_temp.new_requests()),
  array['org_admin_granted'],
  'promoting to org admin alerts'
);

select pg_temp.mark();
insert into public.audit_log (org_id, action, details) values
  ('00000010-0000-0000-0000-0000000000aa', 'export.large', '{"rows": 9000}'),
  ('00000010-0000-0000-0000-0000000000aa', 'data_source.connect', '{}'),
  ('00000010-0000-0000-0000-0000000000aa', 'report.export', '{}'),
  ('00000010-0000-0000-0000-0000000000aa', 'report.run', '{}');
select is(
  (select array_agg(convert_from(body, 'utf8')::jsonb ->> 'kind' order by id) from pg_temp.new_requests()),
  array['large_export', 'external_source_added'],
  'large exports and new external sources alert; ordinary events do not'
);

select pg_temp.mark();
insert into public.audit_log (actor_id, org_id, action, details)
select '00000010-0000-0000-0000-000000000002', '00000010-0000-0000-0000-0000000000aa', 'permission.denied', '{}'
from generate_series(1, 4);
select is((select count(*) from pg_temp.new_requests()), 0::bigint, 'four denials are not a burst');
insert into public.audit_log (actor_id, org_id, action, details)
select '00000010-0000-0000-0000-000000000002', '00000010-0000-0000-0000-0000000000aa', 'permission.denied', '{}'
from generate_series(1, 3);
select is(
  (select array_agg(convert_from(body, 'utf8')::jsonb ->> 'kind') from pg_temp.new_requests()),
  array['permission_denied_burst'],
  'the fifth denial in ten minutes alerts once, later ones do not'
);

select pg_temp.mark();
delete from vault.secrets where name = 'n8n_webhook_token';
insert into public.audit_log (org_id, action, details) values ('00000010-0000-0000-0000-0000000000aa', 'export.large', '{}');
select is((select count(*) from pg_temp.new_requests()), 0::bigint, 'without Vault settings nothing is sent and the insert succeeds');

select ok(
  not has_function_privilege('authenticated', 'private.notify_security_alert()', 'execute')
  and not has_function_privilege('anon', 'private.notify_security_alert()', 'execute'),
  'clients cannot call the alert function'
);
select ok(
  not has_schema_privilege('authenticated', 'private', 'usage') and not has_schema_privilege('anon', 'private', 'usage'),
  'the private schema is closed to clients'
);

select * from finish();
rollback;
