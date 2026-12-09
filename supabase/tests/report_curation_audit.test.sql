-- Saving reports and promoting verified queries are audited with the acting user.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into auth.users (id, email) values
  ('0000000e-0000-0000-0000-000000000001', 'admin@e.local'),
  ('0000000e-0000-0000-0000-000000000002', 'analyst@e.local');
insert into public.organizations (id, name) values ('0000000e-0000-0000-0000-00000000000e', 'Org E');
insert into public.profiles (id, org_id, email, org_role) values
  ('0000000e-0000-0000-0000-000000000001', '0000000e-0000-0000-0000-00000000000e', 'admin@e.local', 'member'),
  ('0000000e-0000-0000-0000-000000000002', '0000000e-0000-0000-0000-00000000000e', 'analyst@e.local', 'member');
insert into public.projects (id, org_id, name) values
  ('e1000000-0000-0000-0000-000000000001', '0000000e-0000-0000-0000-00000000000e', 'PE');
insert into public.project_members (project_id, user_id, role) values
  ('e1000000-0000-0000-0000-000000000001', '0000000e-0000-0000-0000-000000000001', 'project_admin'),
  ('e1000000-0000-0000-0000-000000000001', '0000000e-0000-0000-0000-000000000002', 'analyst');
insert into public.reports (id, project_id, owner_id, title) values
  ('e2000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000001',
   '0000000e-0000-0000-0000-000000000002', 'Ciro');

-- The analyst saves their own report.
select set_config('request.jwt.claims',
  '{"sub":"0000000e-0000-0000-0000-000000000002","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
update public.reports set is_saved = true where id = 'e2000000-0000-0000-0000-000000000001';
update public.reports set title = 'Ciro 2' where id = 'e2000000-0000-0000-0000-000000000001';
select throws_ok(
  $$ insert into public.verified_queries (project_id, question, sql, created_by)
     values ('e1000000-0000-0000-0000-000000000001', 'q', 'select 1', '0000000e-0000-0000-0000-000000000002') $$,
  '42501', null, 'analysts cannot add verified queries');
reset role;

select is(
  (select array_agg(action order by id) from public.audit_log where entity_id = 'e2000000-0000-0000-0000-000000000001'),
  array['report.save'],
  'saving is audited once; a title change is not');
select is(
  (select actor_id from public.audit_log where entity_id = 'e2000000-0000-0000-0000-000000000001'),
  '0000000e-0000-0000-0000-000000000002'::uuid,
  'the save is attributed to the analyst');

-- The project admin promotes a query and then removes it.
select set_config('request.jwt.claims',
  '{"sub":"0000000e-0000-0000-0000-000000000001","role":"authenticated","aal":"aal1"}', true);
set local role authenticated;
select lives_ok(
  $$ insert into public.verified_queries (id, project_id, question, sql, created_by)
     values ('e3000000-0000-0000-0000-000000000001', 'e1000000-0000-0000-0000-000000000001',
             'Bölgelere göre ciro', 'select 1', '0000000e-0000-0000-0000-000000000001') $$,
  'project admins can add verified queries');
delete from public.verified_queries where id = 'e3000000-0000-0000-0000-000000000001';
reset role;

select is(
  (select array_agg(action order by id) from public.audit_log where entity_id = 'e3000000-0000-0000-0000-000000000001'),
  array['verified_query.insert', 'verified_query.delete'],
  'verified query changes are audited');
select is(
  (select details ->> 'question' from public.audit_log
    where entity_id = 'e3000000-0000-0000-0000-000000000001' and action = 'verified_query.insert'),
  'Bölgelere göre ciro',
  'the audit row carries the question');

select * from finish();
rollback;
