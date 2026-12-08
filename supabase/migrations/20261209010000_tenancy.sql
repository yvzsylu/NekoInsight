-- Tenancy and permissions: organizations, profiles, projects, project members.
-- PROJECT.md §2 (roles) and §5 (data model).

-- ---------------------------------------------------------------------------
-- Enums. project_role is declared from weakest to strongest so that enum
-- comparison (`>=`) expresses the role order viewer < analyst < project_admin.
-- ---------------------------------------------------------------------------
create type public.org_role as enum ('member', 'admin', 'owner');
create type public.project_role as enum ('viewer', 'analyst', 'project_admin');
create type public.llm_data_access as enum ('schema_only', 'aggregates', 'rows');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 200),
  created_at timestamptz not null default now()
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete restrict,
  email text not null,
  full_name text check (full_name is null or length(full_name) <= 200),
  org_role public.org_role not null default 'member',
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index profiles_org_id_idx on public.profiles (org_id);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete restrict,
  name text not null check (length(trim(name)) between 1 and 200),
  description text check (description is null or length(description) <= 2000),
  llm_data_access public.llm_data_access not null default 'aggregates',
  -- Stable short id used for the project's data schema `ds_<short_id>`.
  short_id text not null generated always as (left(replace(id::text, '-', ''), 12)) stored unique,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (org_id, name)
);
create index projects_org_id_idx on public.projects (org_id);

create table public.project_members (
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.project_role not null,
  granted_by uuid references public.profiles (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (project_id, user_id)
);
create index project_members_user_id_idx on public.project_members (user_id);

-- Global switches. `require_admin_mfa` = true makes org-admin writes require aal2.
create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);
insert into public.app_settings (key, value) values ('require_admin_mfa', 'true'::jsonb);

-- ---------------------------------------------------------------------------
-- Helper functions. security definer so that RLS policies can call them
-- without recursing into the policies of the tables they read.
-- ---------------------------------------------------------------------------
create function public.current_org_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select p.org_id
  from public.profiles p
  where p.id = auth.uid() and p.is_active
$$;

create function public.is_org_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles p
    where p.id = auth.uid()
      and p.is_active
      and p.org_role in ('admin', 'owner')
  )
$$;

-- The caller's effective role on a project: org owners/admins of the project's
-- organization are project_admin everywhere; otherwise the membership role.
create function public.project_role(p_project_id uuid)
returns public.project_role
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when p.org_role in ('admin', 'owner') then 'project_admin'::public.project_role
    else (
      select m.role
      from public.project_members m
      where m.project_id = pr.id and m.user_id = p.id
    )
  end
  from public.projects pr
  join public.profiles p on p.org_id = pr.org_id
  where pr.id = p_project_id
    and p.id = auth.uid()
    and p.is_active
$$;

create function public.has_project_role(p_project_id uuid, p_min_role public.project_role)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(public.project_role(p_project_id) >= p_min_role, false)
$$;

-- True when org-admin writes are allowed for the current session: either MFA is
-- not required, or the session has completed MFA (aal2).
create function public.admin_mfa_satisfied()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((auth.jwt() ->> 'aal') = 'aal2', false)
    or not coalesce(
      (select s.value = 'true'::jsonb from public.app_settings s where s.key = 'require_admin_mfa'),
      true
    )
$$;

revoke execute on function
  public.current_org_id(),
  public.is_org_admin(),
  public.project_role(uuid),
  public.has_project_role(uuid, public.project_role),
  public.admin_mfa_satisfied()
from public, anon;

grant execute on function
  public.current_org_id(),
  public.is_org_admin(),
  public.project_role(uuid),
  public.has_project_role(uuid, public.project_role),
  public.admin_mfa_satisfied()
to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Grants. auto_expose_new_tables is off, so the Data API roles only get what is
-- granted here. anon gets nothing. Role and membership changes go through the
-- `admin` Edge Function (secret key) or org admins.
-- ---------------------------------------------------------------------------
revoke all on public.organizations, public.profiles, public.projects,
  public.project_members, public.app_settings from anon, authenticated;

grant select, update (name) on public.organizations to authenticated;
grant select, update (full_name) on public.profiles to authenticated;
grant select, insert, update (name, description, llm_data_access), delete on public.projects to authenticated;
grant select, insert, update (role), delete on public.project_members to authenticated;
grant select on public.app_settings to authenticated;

grant all on public.organizations, public.profiles, public.projects,
  public.project_members, public.app_settings to service_role;

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.app_settings enable row level security;

-- organizations
create policy organizations_select on public.organizations
  for select to authenticated
  using (id = (select public.current_org_id()));

create policy organizations_update on public.organizations
  for update to authenticated
  using (id = (select public.current_org_id()) and (select public.is_org_admin()))
  with check (id = (select public.current_org_id()));

-- profiles: members of the same organization can see each other.
create policy profiles_select on public.profiles
  for select to authenticated
  using (org_id = (select public.current_org_id()) or id = (select auth.uid()));

-- Users edit their own display name; org admins edit names in their org.
create policy profiles_update on public.profiles
  for update to authenticated
  using (
    id = (select auth.uid())
    or (org_id = (select public.current_org_id()) and (select public.is_org_admin()))
  )
  with check (org_id = (select public.current_org_id()));

-- projects: org admins see every project of their org; others only their projects.
create policy projects_select on public.projects
  for select to authenticated
  using (
    org_id = (select public.current_org_id())
    and ((select public.is_org_admin()) or public.has_project_role(id, 'viewer'))
  );

create policy projects_insert on public.projects
  for insert to authenticated
  with check (org_id = (select public.current_org_id()) and (select public.is_org_admin()));

create policy projects_update on public.projects
  for update to authenticated
  using (org_id = (select public.current_org_id()) and (select public.is_org_admin()))
  with check (org_id = (select public.current_org_id()));

create policy projects_delete on public.projects
  for delete to authenticated
  using (org_id = (select public.current_org_id()) and (select public.is_org_admin()));

-- project_members: visible to members of the same project.
create policy project_members_select on public.project_members
  for select to authenticated
  using (public.has_project_role(project_id, 'viewer'));

create policy project_members_insert on public.project_members
  for insert to authenticated
  with check (
    (select public.is_org_admin())
    and exists (
      select 1 from public.projects pr
      where pr.id = project_id and pr.org_id = (select public.current_org_id())
    )
    and exists (
      select 1 from public.profiles pf
      where pf.id = user_id and pf.org_id = (select public.current_org_id())
    )
  );

create policy project_members_update on public.project_members
  for update to authenticated
  using (
    (select public.is_org_admin())
    and exists (
      select 1 from public.projects pr
      where pr.id = project_id and pr.org_id = (select public.current_org_id())
    )
  );

create policy project_members_delete on public.project_members
  for delete to authenticated
  using (
    (select public.is_org_admin())
    and exists (
      select 1 from public.projects pr
      where pr.id = project_id and pr.org_id = (select public.current_org_id())
    )
  );

-- app_settings: readable by signed-in users, written only with the secret key.
create policy app_settings_select on public.app_settings
  for select to authenticated
  using (true);

-- Restrictive MFA policies: org-admin-only writes also need aal2 when
-- `require_admin_mfa` is on. Users editing their own display name are exempt.
create policy organizations_write_mfa on public.organizations
  as restrictive for update to authenticated
  using ((select public.admin_mfa_satisfied()));

create policy profiles_update_mfa on public.profiles
  as restrictive for update to authenticated
  using (id = (select auth.uid()) or (select public.admin_mfa_satisfied()));

create policy projects_insert_mfa on public.projects
  as restrictive for insert to authenticated
  with check ((select public.admin_mfa_satisfied()));

create policy projects_update_mfa on public.projects
  as restrictive for update to authenticated
  using ((select public.admin_mfa_satisfied()));

create policy projects_delete_mfa on public.projects
  as restrictive for delete to authenticated
  using ((select public.admin_mfa_satisfied()));

create policy project_members_insert_mfa on public.project_members
  as restrictive for insert to authenticated
  with check ((select public.admin_mfa_satisfied()));

create policy project_members_update_mfa on public.project_members
  as restrictive for update to authenticated
  using ((select public.admin_mfa_satisfied()));

create policy project_members_delete_mfa on public.project_members
  as restrictive for delete to authenticated
  using ((select public.admin_mfa_satisfied()));
