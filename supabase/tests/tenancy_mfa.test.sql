-- Org-admin writes need aal2 when app_settings.require_admin_mfa is on,
-- and work at aal1 when it is off. Non-admins can never create projects.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'admin@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'member@test.local');
insert into public.organizations (id, name) values ('00000000-0000-0000-0000-00000000000a', 'Test Org');
insert into public.profiles (id, org_id, email, org_role) values
  ('00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a', 'admin@test.local', 'admin'),
  ('00000000-0000-0000-0000-0000000000b1', '00000000-0000-0000-0000-00000000000a', 'member@test.local', 'member');

create function pg_temp.act_as(p_user uuid, p_aal text) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'aal', p_aal)::text, true);
  set local role authenticated;
$$;

-- MFA required (the migration default; the local seed turns it off, so set it explicitly)
update public.app_settings set value = 'true'::jsonb where key = 'require_admin_mfa';
select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1', 'aal1');
select throws_ok(
  $$ insert into public.projects (org_id, name) values ('00000000-0000-0000-0000-00000000000a', 'P aal1') $$,
  '42501', null, 'admin at aal1 cannot create a project while MFA is required'
);

select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1', 'aal2');
select lives_ok(
  $$ insert into public.projects (org_id, name) values ('00000000-0000-0000-0000-00000000000a', 'P aal2') $$,
  'admin at aal2 can create a project while MFA is required'
);

select pg_temp.act_as('00000000-0000-0000-0000-0000000000b1', 'aal1');
select lives_ok(
  $$ update public.profiles set full_name = 'Member Name' where id = '00000000-0000-0000-0000-0000000000b1' $$,
  'a user can rename themselves at aal1 while MFA is required'
);
reset role;
select is(
  (select full_name from public.profiles where id = '00000000-0000-0000-0000-0000000000b1'),
  'Member Name',
  'the self rename was applied'
);

select pg_temp.act_as('00000000-0000-0000-0000-0000000000b1', 'aal2');
select throws_ok(
  $$ insert into public.projects (org_id, name) values ('00000000-0000-0000-0000-00000000000a', 'P member') $$,
  '42501', null, 'a member cannot create a project even at aal2'
);

-- MFA not required (local demo setting)
reset role;
update public.app_settings set value = 'false'::jsonb where key = 'require_admin_mfa';

select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1', 'aal1');
select lives_ok(
  $$ insert into public.projects (org_id, name) values ('00000000-0000-0000-0000-00000000000a', 'P no mfa') $$,
  'admin at aal1 can create a project when MFA is not required'
);

select pg_temp.act_as('00000000-0000-0000-0000-0000000000b1', 'aal1');
select throws_ok(
  $$ insert into public.projects (org_id, name) values ('00000000-0000-0000-0000-00000000000a', 'P member 2') $$,
  '42501', null, 'a member still cannot create a project when MFA is not required'
);

select pg_temp.act_as('00000000-0000-0000-0000-0000000000a1', 'aal1');
select is(
  (select count(*)::int from public.projects),
  2,
  'the admin sees both projects created by admins'
);

select * from finish();
rollback;
