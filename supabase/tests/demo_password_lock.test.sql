-- Shared demo accounts keep their published password while the lock is on.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into auth.users (id, email, encrypted_password) values
  ('0000000d-0000-0000-0000-000000000001', 'shared@demo.local', 'hash-published'),
  ('0000000d-0000-0000-0000-000000000002', 'real@company.test', 'hash-real');

update public.app_settings set value = 'true'::jsonb where key = 'demo_passwords_locked';
update auth.users set encrypted_password = 'hash-changed' where id = '0000000d-0000-0000-0000-000000000001';
select is((select encrypted_password from auth.users where id = '0000000d-0000-0000-0000-000000000001'),
  'hash-published', 'a locked demo account keeps its password');
update auth.users set encrypted_password = 'hash-changed' where id = '0000000d-0000-0000-0000-000000000002';
select is((select encrypted_password from auth.users where id = '0000000d-0000-0000-0000-000000000002'),
  'hash-changed', 'other accounts can change their password');

update public.app_settings set value = 'false'::jsonb where key = 'demo_passwords_locked';
update auth.users set encrypted_password = 'hash-reseeded' where id = '0000000d-0000-0000-0000-000000000001';
select is((select encrypted_password from auth.users where id = '0000000d-0000-0000-0000-000000000001'),
  'hash-reseeded', 'with the lock off (seed) the demo password can be set');

set local role authenticated;
select throws_ok($$ update public.app_settings set value = 'false'::jsonb where key = 'demo_passwords_locked' $$,
  '42501', null, 'clients cannot lift the lock');
reset role;

select * from finish();
rollback;
