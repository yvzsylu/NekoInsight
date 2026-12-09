-- Stores the n8n webhook base URL and token in Vault for the security-alert trigger.
-- Run by `make env-db` (scripts/env-db.sh), which sets :webhook_url and :webhook_token.
\set ON_ERROR_STOP on

select vault.update_secret(s.id, :'webhook_url')
from vault.secrets s where s.name = 'n8n_webhook_url';
select vault.create_secret(:'webhook_url', 'n8n_webhook_url', 'n8n webhook base URL (WF-03 security alerts)')
where not exists (select 1 from vault.secrets where name = 'n8n_webhook_url');

select vault.update_secret(s.id, :'webhook_token')
from vault.secrets s where s.name = 'n8n_webhook_token';
select vault.create_secret(:'webhook_token', 'n8n_webhook_token', 'Header token n8n expects on database webhooks')
where not exists (select 1 from vault.secrets where name = 'n8n_webhook_token');
