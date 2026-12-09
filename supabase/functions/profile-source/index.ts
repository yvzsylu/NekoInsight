import { logEvent } from '../_shared/audit.ts';
import { handle, requireUser } from '../_shared/auth.ts';
import { postgres } from '../_shared/deps.ts';
import { AppError, jsonResponse } from '../_shared/errors.ts';
import { executeInternal, getInternalPool, loadVaultSecret, runReadOnly } from '../_shared/executor.ts';
import { createProvider } from '../_shared/llm/index.ts';
import { requireProjectRole } from '../_shared/permissions.ts';
import { admitAiRequest } from '../_shared/rateLimit.ts';
import { readJson } from '../_shared/request.ts';
import { ProfileSourceRequest } from '../_shared/schemas.ts';
import { type DataAccess, DictionaryDraft, prepare, PROFILE_SYSTEM, profileMessages } from './draft.ts';
import { mockDictionary } from './mock.ts';
import { saveProfile } from './save.ts';
import { computeStats, type Runner } from './stats.ts';

interface ColumnRow {
  id: string;
  column_name: string;
  data_type: string;
  is_sensitive: boolean;
  ordinal: number;
}

Deno.serve(handle(['user'], async ({ req, caller, admin, env, requestId }) => {
  const deadlineAt = Date.now() + env.JOB_DEADLINE_MS;
  const userId = requireUser(caller);
  const body = await readJson(req, ProfileSourceRequest);

  const { data: source } = await admin.from('data_sources')
    .select('id, project_id, kind, name, schema_name, vault_secret_name, projects!inner(llm_data_access)')
    .eq('id', body.dataSourceId).maybeSingle();
  if (!source) throw new AppError('not_found', 'Data source not found');
  await requireProjectRole(admin, userId, source.project_id, 'project_admin');
  // Profiling uses only the fast model, so it does not touch the smart budget.
  await admitAiRequest(admin, userId, source.project_id, { perMinute: env.AI_RATE_LIMIT_PER_MINUTE });

  const { data: tableRows, error: tablesError } = await admin.from('dataset_tables')
    .select('id, table_name, dataset_columns(id, column_name, data_type, is_sensitive, ordinal)')
    .eq('data_source_id', source.id).order('table_name');
  if (tablesError) throw new Error(`dataset_tables read failed: ${tablesError.message}`);
  if (!tableRows || tableRows.length === 0) throw new AppError('bad_request', 'The data source has no tables yet');

  const tableIds = new Map<string, string>();
  const columnIds = new Map<string, string>();
  const alreadySensitive = new Set<string>();
  const tables = tableRows.map((t) => {
    tableIds.set(t.table_name, t.id);
    const columns = [...(t.dataset_columns as ColumnRow[])].sort((a, b) => a.ordinal - b.ordinal);
    for (const c of columns) {
      columnIds.set(`${t.table_name}.${c.column_name}`, c.id);
      if (c.is_sensitive) alreadySensitive.add(`${t.table_name}.${c.column_name}`);
    }
    return {
      name: t.table_name as string,
      columns: columns.map((c) => ({ name: c.column_name, dataType: c.data_type })),
    };
  });

  await admin.from('data_sources').update({ status: 'profiling', status_detail: null }).eq('id', source.id);
  const pool = getInternalPool(env.SUPABASE_DB_URL);
  const external = source.kind === 'postgres'
    ? postgres(await loadVaultSecret(env.SUPABASE_DB_URL, source.vault_secret_name), {
      max: 2,
      prepare: false,
      onnotice: () => {},
    })
    : undefined;
  try {
    const run: Runner = external
      ? (options) => runReadOnly(external, { ...options, schema: source.schema_name })
      : (options) => executeInternal(env.SUPABASE_DB_URL, { ...options, schema: source.schema_name });
    const stats = await computeStats(run, tables);
    const access = (source.projects as unknown as { llm_data_access: DataAccess }).llm_data_access;
    const prepared = prepare(stats, access, alreadySensitive);

    const provider = createProvider(env, { responders: { 'profile.dictionary': () => mockDictionary(prepared) } }, {
      deadlineAt,
    });
    const llm = await provider.generateJson({
      name: 'profile.dictionary',
      schema: DictionaryDraft,
      system: PROFILE_SYSTEM,
      messages: profileMessages(source.name, prepared),
      model: 'fast',
      thinking: 'low',
    });

    const summary = await saveProfile(pool, {
      dataSourceId: source.id,
      projectId: source.project_id,
      tables: prepared,
      draft: llm.data,
      tableIds,
      columnIds,
    });
    await logEvent(admin, {
      action: 'data_source.profile',
      actorId: userId,
      projectId: source.project_id,
      entity: 'data_source',
      entityId: source.id,
      details: { ...summary, model: llm.model, tokens: llm.usage.totalTokens, latencyMs: llm.latencyMs, access },
    });
    return jsonResponse({ dataSourceId: source.id, ...summary, model: llm.model, tokens: llm.usage.totalTokens });
  } catch (error) {
    const detail = error instanceof AppError ? error.message : `Profiling failed (request ${requestId})`;
    await admin.from('data_sources').update({ status: 'error', status_detail: detail }).eq('id', source.id);
    throw error;
  } finally {
    await external?.end({ timeout: 2 });
  }
}));
