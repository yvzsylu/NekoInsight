-- The private `uploads` bucket: only project admins of the path's project can write, read or delete.
begin;
create extension if not exists pgtap with schema extensions;
select plan(8);

insert into auth.users (id, email) values
  ('00000012-0000-0000-0000-000000000001', 'padmin@u.local'),
  ('00000012-0000-0000-0000-000000000002', 'analyst@u.local'),
  ('00000012-0000-0000-0000-000000000003', 'otheradmin@u.local');
insert into public.organizations (id, name) values ('00000012-0000-0000-0000-0000000000ee', 'Org U');
insert into public.profiles (id, org_id, email, org_role) values
  ('00000012-0000-0000-0000-000000000001', '00000012-0000-0000-0000-0000000000ee', 'padmin@u.local', 'member'),
  ('00000012-0000-0000-0000-000000000002', '00000012-0000-0000-0000-0000000000ee', 'analyst@u.local', 'member'),
  ('00000012-0000-0000-0000-000000000003', '00000012-0000-0000-0000-0000000000ee', 'otheradmin@u.local', 'member');
insert into public.projects (id, org_id, name) values
  ('e1000012-0000-0000-0000-000000000001', '00000012-0000-0000-0000-0000000000ee', 'PU1'),
  ('e2000012-0000-0000-0000-000000000002', '00000012-0000-0000-0000-0000000000ee', 'PU2');
insert into public.project_members (project_id, user_id, role) values
  ('e1000012-0000-0000-0000-000000000001', '00000012-0000-0000-0000-000000000001', 'project_admin'),
  ('e1000012-0000-0000-0000-000000000001', '00000012-0000-0000-0000-000000000002', 'analyst'),
  ('e2000012-0000-0000-0000-000000000002', '00000012-0000-0000-0000-000000000003', 'project_admin');

create function pg_temp.act_as(p_user uuid) returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_user, 'role', 'authenticated', 'aal', 'aal1')::text, true);
  set local role authenticated;
$$;

select is((select public from storage.buckets where id = 'uploads'), false, 'the uploads bucket is private');

select pg_temp.act_as('00000012-0000-0000-0000-000000000001');
select lives_ok(
  $$insert into storage.objects (bucket_id, name, owner_id) values ('uploads', 'e1000012-0000-0000-0000-000000000001/sales.csv', '00000012-0000-0000-0000-000000000001')$$,
  'a project admin uploads into their project folder'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('uploads', 'e2000012-0000-0000-0000-000000000002/x.csv')$$,
  '42501', null, 'not into another project''s folder'
);
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('uploads', 'x.csv')$$,
  '42501', null, 'not outside a project folder'
);
reset role;

select pg_temp.act_as('00000012-0000-0000-0000-000000000002');
select throws_ok(
  $$insert into storage.objects (bucket_id, name) values ('uploads', 'e1000012-0000-0000-0000-000000000001/a.csv')$$,
  '42501', null, 'an analyst cannot upload'
);
select is((select count(*) from storage.objects where bucket_id = 'uploads'), 0::bigint, 'an analyst cannot list uploads');
reset role;

select pg_temp.act_as('00000012-0000-0000-0000-000000000003');
select is((select count(*) from storage.objects where bucket_id = 'uploads'), 0::bigint, 'another project''s admin cannot see the file');
reset role;

set local role anon;
select is((select count(*) from storage.objects where bucket_id = 'uploads'), 0::bigint, 'anon sees nothing');
reset role;

select * from finish();
rollback;
