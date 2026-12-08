import { logEvent } from '../_shared/audit.ts';
import { handle, requireUser } from '../_shared/auth.ts';
import { postgres } from '../_shared/deps.ts';
import { AppError, jsonResponse } from '../_shared/errors.ts';
import { getInternalPool } from '../_shared/executor.ts';
import { requireProjectRole } from '../_shared/permissions.ts';
import { readJson } from '../_shared/request.ts';
import { ConnectSourceRequest } from '../_shared/schemas.ts';
import { listTables, verifyReadOnly } from './inspect.ts';
import { storeExternalSource } from './store.ts';

Deno.serve(handle(['user'], async ({ req, caller, admin, env }) => {
  const userId = requireUser(caller);
  const body = await readJson(req, ConnectSourceRequest);
  await requireProjectRole(admin, userId, body.projectId, 'project_admin');

  const { data: clash } = await admin.from('data_sources').select('id')
    .eq('project_id', body.projectId).eq('name', body.name).maybeSingle();
  if (clash) throw new AppError('conflict', 'A data source with this name already exists');

  const external = postgres(body.connectionUrl, {
    max: 1,
    connect_timeout: 8,
    idle_timeout: 5,
    prepare: false,
    onnotice: () => {},
    connection: { application_name: 'nekoinsight-connect', statement_timeout: 10_000 },
  });
  try {
    try {
      await external`select 1`;
    } catch (error) {
      // Driver messages can echo host details: log only the class and code, answer generically.
      const code = error && typeof error === 'object' && 'code' in error ? String(error.code) : undefined;
      console.warn(JSON.stringify({ level: 'warn', event: 'connect_failed', code, kind: (error as Error)?.name }));
      throw new AppError('bad_request', 'Could not connect with these credentials');
    }
    const verdict = await verifyReadOnly(external, body.schema);
    if (!verdict.ok) {
      await logEvent(admin, {
        action: 'data_source.connect_rejected',
        actorId: userId,
        projectId: body.projectId,
        entity: 'data_source',
        details: { name: body.name, schema: body.schema, reasons: verdict.reasons },
      });
      throw new AppError('bad_request', 'The database user must be read-only', { reasons: verdict.reasons });
    }
    const tables = await listTables(external, body.schema);
    if (tables.length === 0) throw new AppError('bad_request', `No readable tables in schema "${body.schema}"`);

    const dataSourceId = crypto.randomUUID();
    await storeExternalSource(getInternalPool(env.SUPABASE_DB_URL), {
      dataSourceId,
      projectId: body.projectId,
      name: body.name,
      schema: body.schema,
      connectionUrl: body.connectionUrl,
      userId,
      tables,
    });
    await logEvent(admin, {
      action: 'data_source.connect',
      actorId: userId,
      projectId: body.projectId,
      entity: 'data_source',
      entityId: dataSourceId,
      details: { name: body.name, schema: body.schema, tables: tables.length },
    });
    return jsonResponse({
      dataSourceId,
      tables: tables.map((t) => ({ name: t.name, rowEstimate: t.rowEstimate, columns: t.columns.length })),
    });
  } finally {
    await external.end({ timeout: 2 });
  }
}));
