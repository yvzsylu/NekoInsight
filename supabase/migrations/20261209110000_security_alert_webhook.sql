-- WF-03: post sensitive audit events to n8n through pg_net.
-- The webhook URL and token live in Vault (automation/n8n/scripts/vault-secrets.sql, run by `make env-db`).
-- The payload carries IDs only; n8n reads the details back with the secret key.

create extension if not exists pg_net with schema extensions;

-- Internal helpers that the Data API never exposes.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- Which audit events alert admins, or null when the event is not sensitive.
create or replace function private.security_alert_kind(p_event public.audit_log)
returns text
language plpgsql
stable
set search_path = ''
as $$
declare
  v_burst_size constant int := 5;
  v_burst_window constant interval := interval '10 minutes';
  v_recent int;
begin
  case p_event.action
    when 'member.project_role_insert', 'member.project_role_update' then
      if p_event.details ->> 'to' = 'project_admin' then
        return 'project_admin_granted';
      end if;
    when 'member.org_role_change' then
      if p_event.details ->> 'to' in ('admin', 'owner') then
        return 'org_admin_granted';
      end if;
    when 'export.large' then
      return 'large_export';
    when 'data_source.connect' then
      return 'external_source_added';
    when 'permission.denied' then
      -- Alert once per burst: when the actor's denials in the window reach the threshold.
      select count(*) into v_recent
      from public.audit_log a
      where a.action = 'permission.denied'
        and a.actor_id is not distinct from p_event.actor_id
        and a.at > p_event.at - v_burst_window
        and a.id <= p_event.id;
      if v_recent = v_burst_size then
        return 'permission_denied_burst';
      end if;
    else
      null;
  end case;
  return null;
end;
$$;

create or replace function private.notify_security_alert()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_kind text := private.security_alert_kind(new);
  v_url text;
  v_token text;
begin
  if v_kind is null then
    return null;
  end if;

  select s.decrypted_secret into v_url from vault.decrypted_secrets s where s.name = 'n8n_webhook_url';
  select s.decrypted_secret into v_token from vault.decrypted_secrets s where s.name = 'n8n_webhook_token';
  if v_url is null or v_token is null then
    return null; -- automation not configured (e.g. a fresh database before `make env-db`)
  end if;

  begin
    perform net.http_post(
      url := v_url || '/neko-security-alert',
      body := jsonb_build_object('auditId', new.id, 'kind', v_kind),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-neko-webhook-token', v_token),
      timeout_milliseconds := 5000
    );
  exception when others then
    -- An unreachable alert channel must never block the audited action.
    raise warning 'security alert webhook failed: %', sqlerrm;
  end;
  return null;
end;
$$;

revoke execute on function private.security_alert_kind(public.audit_log) from public, anon, authenticated;
revoke execute on function private.notify_security_alert() from public, anon, authenticated;

create trigger audit_log_security_alert
after insert on public.audit_log
for each row
when (new.action in (
  'member.project_role_insert', 'member.project_role_update', 'member.org_role_change',
  'export.large', 'data_source.connect', 'permission.denied'
))
execute function private.notify_security_alert();
