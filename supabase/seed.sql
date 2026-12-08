-- Local demo seed (runs after migrations on `supabase db reset`).
-- Demo users and memberships are created by `make seed` (tools/seed) through the
-- Auth admin API, because auth users need hashed passwords and identities.

-- Local demo only: org-admin writes do not require MFA (aal2). README explains
-- how to turn it back on: update public.app_settings set value = 'true' where key = 'require_admin_mfa';
update public.app_settings set value = 'false'::jsonb, updated_at = now() where key = 'require_admin_mfa';

insert into public.organizations (id, name)
values ('0de10000-0000-4000-8000-000000000001', 'Neko Demo')
on conflict (id) do nothing;

-- Fixed ids keep the data schemas stable: ds_a1b2c3d40001 and ds_a1b2c3d40002.
insert into public.projects (id, org_id, name, description, llm_data_access)
values
  ('a1b2c3d4-0001-4000-8000-000000000001', '0de10000-0000-4000-8000-000000000001', 'Neko Parts',
   'Otomotiv yedek parça dağıtımı: bayiler, ürünler, siparişler, stok, iadeler.', 'aggregates'),
  ('a1b2c3d4-0002-4000-8000-000000000002', '0de10000-0000-4000-8000-000000000001', 'Fresh Foods',
   'Gıda toptan satış: mağazalar, ürünler, satışlar ve fire.', 'aggregates')
on conflict (id) do nothing;
