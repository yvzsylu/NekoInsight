-- Shared demo accounts (*@demo.local) have published passwords. While `demo_passwords_locked` is
-- true, a password change on those accounts is ignored, so one visitor cannot lock the others out.
-- The seed turns the lock off while it sets the demo passwords and on again afterwards.
-- Off by default: real users and fresh databases are not affected.
insert into public.app_settings (key, value) values ('demo_passwords_locked', 'false'::jsonb)
on conflict (key) do nothing;

create function private.keep_demo_password()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.email like '%@demo.local'
     and new.encrypted_password is distinct from old.encrypted_password
     and coalesce((select s.value = 'true'::jsonb from public.app_settings s where s.key = 'demo_passwords_locked'), false)
  then
    -- Keep the published password; the change request itself still succeeds.
    new.encrypted_password := old.encrypted_password;
  end if;
  return new;
end;
$$;

revoke execute on function private.keep_demo_password() from public, anon, authenticated;

create trigger auth_users_keep_demo_password
  before update of encrypted_password on auth.users
  for each row execute function private.keep_demo_password();
