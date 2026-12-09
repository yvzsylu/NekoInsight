-- Audit report curation: saving a report shares it with the project's viewers, and verified
-- queries steer the AI for everyone in the project, so both are privileged changes.
create function public.audit_report_curation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_project uuid;
  v_action text;
  v_entity_id text;
  v_details jsonb;
begin
  if tg_table_name = 'reports' then
    v_action := case when new.is_saved then 'report.save' else 'report.unsave' end;
    v_project := new.project_id;
    v_entity_id := new.id::text;
    v_details := jsonb_build_object('title', new.title, 'owner_id', new.owner_id);
  else
    v_action := 'verified_query.' || lower(tg_op);
    v_project := coalesce(new.project_id, old.project_id);
    v_entity_id := coalesce(new.id, old.id)::text;
    v_details := jsonb_build_object('question', coalesce(new.question, old.question));
  end if;

  insert into public.audit_log (actor_id, org_id, project_id, action, entity, entity_id, details)
  values (
    auth.uid(),
    (select pr.org_id from public.projects pr where pr.id = v_project),
    v_project,
    v_action,
    tg_table_name,
    v_entity_id,
    v_details
  );
  return coalesce(new, old);
end;
$$;

revoke execute on function public.audit_report_curation() from public, anon, authenticated;

create trigger audit_reports_saved
  after update of is_saved on public.reports
  for each row when (old.is_saved is distinct from new.is_saved)
  execute function public.audit_report_curation();

create trigger audit_verified_queries
  after insert or update or delete on public.verified_queries
  for each row execute function public.audit_report_curation();
