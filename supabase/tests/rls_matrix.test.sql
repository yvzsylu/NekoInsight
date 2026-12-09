-- Org isolation, project isolation, role matrix, sensitive columns and ds_* reachability.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

-- Fixture -------------------------------------------------------------------
-- Org A: owner, analyst (P1), viewer (P1), foods analyst (P2 only). Org B: owner.
update public.app_settings set value = 'false'::jsonb where key = 'require_admin_mfa';

insert into auth.users (id, email) values
  ('0000000a-0000-0000-0000-000000000001', 'owner@a.local'),
  ('0000000a-0000-0000-0000-000000000002', 'analyst@a.local'),
  ('0000000a-0000-0000-0000-000000000003', 'viewer@a.local'),
  ('0000000a-0000-0000-0000-000000000004', 'foods@a.local'),
  ('0000000b-0000-0000-0000-000000000001', 'owner@b.local');
insert into public.organizations (id, name) values
  ('0000000a-0000-0000-0000-00000000000a', 'Org A'),
  ('0000000b-0000-0000-0000-00000000000b', 'Org B');
insert into public.profiles (id, org_id, email, org_role) values
  ('0000000a-0000-0000-0000-000000000001', '0000000a-0000-0000-0000-00000000000a', 'owner@a.local', 'owner'),
  ('0000000a-0000-0000-0000-000000000002', '0000000a-0000-0000-0000-00000000000a', 'analyst@a.local', 'member'),
  ('0000000a-0000-0000-0000-000000000003', '0000000a-0000-0000-0000-00000000000a', 'viewer@a.local', 'member'),
  ('0000000a-0000-0000-0000-000000000004', '0000000a-0000-0000-0000-00000000000a', 'foods@a.local', 'member'),
  ('0000000b-0000-0000-0000-000000000001', '0000000b-0000-0000-0000-00000000000b', 'owner@b.local', 'owner');
insert into public.projects (id, org_id, name) values
  ('a1000000-0000-0000-0000-000000000001', '0000000a-0000-0000-0000-00000000000a', 'P1 Parts'),
  ('a2000000-0000-0000-0000-000000000002', '0000000a-0000-0000-0000-00000000000a', 'P2 Foods'),
  ('b3000000-0000-0000-0000-000000000003', '0000000b-0000-0000-0000-00000000000b', 'P3 Other');
insert into public.project_members (project_id, user_id, role) values
  ('a1000000-0000-0000-0000-000000000001', '0000000a-0000-0000-0000-000000000002', 'analyst'),
  ('a1000000-0000-0000-0000-000000000001', '0000000a-0000-0000-0000-000000000003', 'viewer'),
  ('a2000000-0000-0000-0000-000000000002', '0000000a-0000-0000-0000-000000000004', 'analyst');

insert into public.data_sources (id, project_id, kind, name, schema_name) values
  ('d1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', 'upload', 'Sales', 'ds_a10000000000');
insert into public.dataset_tables (id, data_source_id, table_name) values
  ('e1000000-0000-0000-0000-000000000001', 'd1000000-0000-0000-0000-000000000001', 'dealers');
insert into public.dataset_columns (table_id, column_name, data_type, is_sensitive) values
  ('e1000000-0000-0000-0000-000000000001', 'dealer_name', 'text', false),
  ('e1000000-0000-0000-0000-000000000001', 'tax_number', 'text', true);
create table ds_a10000000000.dealers (dealer_name text, tax_number text);

insert into public.reports (id, project_id, owner_id, title, is_saved) values
  ('f1000000-0000-0000-0000-000000000001', 'a1000000-0000-0000-0000-000000000001', '0000000a-0000-0000-0000-000000000002', 'Saved', true),
  ('f1000000-0000-0000-0000-000000000002', 'a1000000-0000-0000-0000-000000000001', '0000000a-0000-0000-0000-000000000002', 'Draft', false);

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
$$;

-- Org isolation --------------------------------------------------------------
select pg_temp.act_as('0000000b-0000-0000-0000-000000000001');
select results_eq($$ select name from public.projects $$, $$ values ('P3 Other') $$,
  'org B owner sees only org B projects');
select is((select count(*)::int from public.profiles where org_id = '0000000a-0000-0000-0000-00000000000a'), 0,
  'org B owner sees no org A profiles');
select is((select count(*)::int from public.organizations), 1, 'org B owner sees only their organization');

-- Project isolation ----------------------------------------------------------
select pg_temp.act_as('0000000a-0000-0000-0000-000000000004');
select results_eq($$ select name from public.projects $$, $$ values ('P2 Foods') $$,
  'foods analyst sees only P2');
select is((select count(*)::int from public.data_sources), 0, 'foods analyst cannot see P1 data sources');
select is((select count(*)::int from public.reports), 0, 'foods analyst cannot see P1 reports, even saved ones');

select pg_temp.act_as('0000000a-0000-0000-0000-000000000001');
select is((select count(*)::int from public.projects), 2, 'org A owner sees every org A project');

-- Role matrix ----------------------------------------------------------------
select pg_temp.act_as('0000000a-0000-0000-0000-000000000003');
select throws_ok(
  $$ insert into public.reports (project_id, owner_id, title)
     values ('a1000000-0000-0000-0000-000000000001', '0000000a-0000-0000-0000-000000000003', 'Viewer report') $$,
  '42501', null, 'viewer cannot create a report');
select throws_ok(
  $$ insert into public.report_versions (report_id, version, instruction, spec, created_by)
     values ('f1000000-0000-0000-0000-000000000001', 2, 'refine', '{}', '0000000a-0000-0000-0000-000000000003') $$,
  '42501', null, 'viewer cannot add a report version');
select results_eq($$ select title from public.reports $$, $$ values ('Saved') $$,
  'viewer sees saved reports only, not drafts');

select pg_temp.act_as('0000000a-0000-0000-0000-000000000002');
select lives_ok(
  $$ insert into public.reports (id, project_id, owner_id, title)
     values ('f1000000-0000-0000-0000-000000000003', 'a1000000-0000-0000-0000-000000000001', '0000000a-0000-0000-0000-000000000002', 'Analyst report') $$,
  'analyst can create a report');
select lives_ok(
  $$ insert into public.report_versions (report_id, version, instruction, spec, created_by)
     values ('f1000000-0000-0000-0000-000000000003', 1, 'ask', '{}', '0000000a-0000-0000-0000-000000000002') $$,
  'analyst can add a report version');
select is((select count(*)::int from public.reports), 3, 'analyst sees saved reports and their own drafts');

-- Sensitive columns ------------------------------------------------------------
select results_eq($$ select column_name from public.dataset_columns $$, $$ values ('dealer_name') $$,
  'analyst does not see sensitive columns');
update public.dataset_columns set is_sensitive = false where column_name = 'dealer_name';
reset role;
select is((select count(*)::int from public.audit_log a join public.dataset_columns c on c.id::text = a.entity_id
            where a.action = 'dictionary.sensitive_change' and c.table_id = 'e1000000-0000-0000-0000-000000000001'), 0,
  'analyst cannot change sensitive flags (no change, no audit row)');

select pg_temp.act_as('0000000a-0000-0000-0000-000000000001');
select is((select count(*)::int from public.dataset_columns), 2, 'project admin (org owner) sees sensitive columns');

-- ds_* schemas are unreachable for API roles ----------------------------------
select pg_temp.act_as('0000000a-0000-0000-0000-000000000002');
select throws_ok($$ select * from ds_a10000000000.dealers $$, '42501', null,
  'authenticated cannot read a ds_* table');
reset role;
set local role anon;
select throws_ok($$ select * from ds_a10000000000.dealers $$, '42501', null,
  'anon cannot read a ds_* table');
reset role;
-- Checked from outside: the reader role cannot even reach pgTAP's schema.
select ok(has_table_privilege('ds_a10000000000_reader', 'ds_a10000000000.dealers', 'select')
  and not has_table_privilege('ds_a10000000000_reader', 'ds_a10000000000.dealers', 'insert'),
  'the project reader role can read, but not write, its schema');
select ok(not has_table_privilege('ds_a10000000000_reader', 'public.reports', 'select')
  and not has_schema_privilege('ds_a10000000000_reader', 'extensions', 'usage'),
  'the project reader role cannot read public tables or use the extensions schema');

select * from finish();
rollback;
