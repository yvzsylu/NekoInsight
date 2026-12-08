-- Helpers for Edge Functions that act on behalf of an explicit user (secret-key
-- callers such as n8n impersonating a schedule owner). Service role only.

create function public.project_role_for(p_user_id uuid, p_project_id uuid)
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
    and p.id = p_user_id
    and p.is_active
$$;

revoke execute on function public.project_role_for(uuid, uuid) from public, anon, authenticated;
grant execute on function public.project_role_for(uuid, uuid) to service_role;
