-- Audit log immutability, audit triggers, rate limits and security definer hygiene.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into auth.users (id, email) values
  ('0000000c-0000-0000-0000-000000000001', 'owner@c.local'),
  ('0000000c-0000-0000-0000-000000000002', 'member@c.local');
insert into public.organizations (id, name) values ('0000000c-0000-0000-0000-00000000000c', 'Org C');
insert into public.profiles (id, org_id, email, org_role) values
  ('0000000c-0000-0000-0000-000000000001', '0000000c-0000-0000-0000-00000000000c', 'owner@c.local', 'owner'),
  ('0000000c-0000-0000-0000-000000000002', '0000000c-0000-0000-0000-00000000000c', 'member@c.local', 'member');
insert into public.projects (id, org_id, name) values
  ('c1000000-0000-0000-0000-000000000001', '0000000c-0000-0000-0000-00000000000c', 'PC'),
  ('c2000000-0000-0000-0000-000000000002', '0000000c-0000-0000-0000-00000000000c', 'PC2');

-- Audit ------------------------------------------------------------------------
select set_config('request.jwt.claims',
  '{"sub":"0000000c-0000-0000-0000-000000000001","role":"authenticated","aal":"aal2"}', true);
insert into public.project_members (project_id, user_id, role)
values ('c1000000-0000-0000-0000-000000000001', '0000000c-0000-0000-0000-000000000002', 'analyst');
select is(
  (select actor_id from public.audit_log
    where action = 'member.project_role_insert' and project_id = 'c1000000-0000-0000-0000-000000000001'),
  '0000000c-0000-0000-0000-000000000001'::uuid,
  'granting a project role writes an audit row with the actor');

select lives_ok(
  $$ select public.log_event('report.create', 'report', 'x', 'c1000000-0000-0000-0000-000000000001', '{"rows": 3}') $$,
  'log_event inserts an audit row');
select throws_ok($$ update public.audit_log set action = 'x.y' $$, '42501', null, 'audit rows cannot be updated');
select throws_ok($$ delete from public.audit_log $$, '42501', null, 'audit rows cannot be deleted');
select throws_ok($$ truncate public.audit_log $$, '42501', null, 'the audit log cannot be truncated');

set local role authenticated;
select throws_ok($$ select public.log_event('export.large') $$, '42501', null,
  'clients cannot call log_event');
select throws_ok($$ insert into public.audit_log (action) values ('x.y') $$, '42501', null,
  'clients cannot insert audit rows directly');
reset role;

-- Rate limits ----------------------------------------------------------------
select is(
  (select array_agg(public.consume_ai_request('0000000c-0000-0000-0000-000000000001', 3)) from generate_series(1, 5)),
  array['smart', 'smart', 'smart', 'per_minute', 'per_minute'],
  'per-minute limit allows 3 requests and rejects the rest; no budget means the smart model');
delete from public.ai_smart_budget;
select is(
  (select array_agg(public.consume_ai_request('0000000c-0000-0000-0000-000000000002', 100,
     case when i % 2 = 0 then 'c1000000-0000-0000-0000-000000000001'::uuid else 'c2000000-0000-0000-0000-000000000002'::uuid end,
     3) order by i) from generate_series(1, 5) i),
  array['smart', 'smart', 'smart', 'fast', 'fast'],
  'the smart budget is shared by all projects; later questions use the fast model and are not blocked');
select is(
  (select used from public.ai_smart_budget),
  3, 'the budget counts only smart questions');
select is(
  public.consume_ai_request('0000000c-0000-0000-0000-000000000001', 3, null, 10),
  'per_minute', 'a rejected request does not use the smart budget');
set local role authenticated;
select throws_ok(
  $$ select public.consume_ai_request('0000000c-0000-0000-0000-000000000001', 1000) $$,
  '42501', null, 'clients cannot call consume_ai_request');
reset role;

-- security definer hygiene -------------------------------------------------------
select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prosecdef
       and not coalesce(p.proconfig @> array['search_path=""'], false) $$,
  'every security definer function in public sets an empty search_path');
select is_empty(
  $$ select p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public' and p.prosecdef
       and has_function_privilege('anon', p.oid, 'execute') $$,
  'anon cannot execute any security definer function in public');

select * from finish();
rollback;
