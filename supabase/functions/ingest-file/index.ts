import { logEvent } from '../_shared/audit.ts';
import { handle, requireUser } from '../_shared/auth.ts';
import { detectDelimiter, parseCsv } from '../_shared/csv.ts';
import { AppError, jsonResponse } from '../_shared/errors.ts';
import { getInternalPool } from '../_shared/executor.ts';
import { requireProjectRole } from '../_shared/permissions.ts';
import { readJson } from '../_shared/request.ts';
import { IngestFileRequest } from '../_shared/schemas.ts';
import { inferColumns, toRecords } from './infer.ts';
import { loadTable, tableExists } from './load.ts';

const MAX_BYTES = 50 * 1024 * 1024;
const MAX_ROWS = 500_000;
const MAX_COLUMNS = 200;

Deno.serve(handle(['user'], async ({ req, caller, admin, env, requestId }) => {
  const userId = requireUser(caller);
  const body = await readJson(req, IngestFileRequest);
  await requireProjectRole(admin, userId, body.projectId, 'project_admin');
  if (!body.path.startsWith(`${body.projectId}/`)) {
    throw new AppError('bad_request', 'File must be in the project folder');
  }

  const { data: project, error: projectError } = await admin
    .from('projects').select('id, short_id').eq('id', body.projectId).single();
  if (projectError || !project) throw new AppError('not_found', 'Project not found');
  const schema = `ds_${project.short_id}`;

  // Find or create the upload data source this table belongs to.
  const { data: existing } = await admin.from('data_sources').select('id, kind')
    .eq('project_id', body.projectId).eq('name', body.dataSourceName).maybeSingle();
  if (existing && existing.kind !== 'upload') {
    throw new AppError('conflict', 'A non-upload source already uses this name');
  }
  let dataSourceId: string = existing?.id;
  if (!dataSourceId) {
    const { data: created, error } = await admin.from('data_sources').insert({
      project_id: body.projectId,
      kind: 'upload',
      name: body.dataSourceName,
      schema_name: schema,
      status: 'ingesting',
      created_by: userId,
    }).select('id').single();
    if (error || !created) throw new Error(`data source insert failed: ${error?.message}`);
    dataSourceId = created.id;
  } else {
    await admin.from('data_sources').update({ status: 'ingesting', status_detail: null }).eq('id', dataSourceId);
  }

  const pool = getInternalPool(env.SUPABASE_DB_URL);
  try {
    // A physical table belongs to exactly one data source of the project.
    const { data: owner } = await admin.from('dataset_tables').select(
      'id, data_source_id, data_sources!inner(project_id)',
    )
      .eq('table_name', body.tableName).eq('data_sources.project_id', body.projectId).maybeSingle();
    if (owner && owner.data_source_id !== dataSourceId) {
      throw new AppError('conflict', 'Another data source owns this table');
    }
    if (!body.replace && (owner || (await tableExists(pool, schema, body.tableName)))) {
      throw new AppError('conflict', 'Table already exists; set replace to overwrite it');
    }

    const { data: file, error: downloadError } = await admin.storage.from('uploads').download(body.path);
    if (downloadError || !file) throw new AppError('not_found', 'Uploaded file not found');
    if (file.size > MAX_BYTES) throw new AppError('payload_too_large', 'File is larger than 50 MB');
    const text = await file.text();
    const delimiter = detectDelimiter(text);
    let rows: string[][];
    try {
      rows = parseCsv(text, delimiter);
    } catch (error) {
      throw new AppError('bad_request', error instanceof Error ? error.message : 'Invalid CSV');
    }
    const [header, ...data] = rows;
    if (!header || data.length === 0) {
      throw new AppError('bad_request', 'CSV needs a header row and at least one data row');
    }
    if (header.length > MAX_COLUMNS) throw new AppError('bad_request', `CSV has more than ${MAX_COLUMNS} columns`);
    if (data.length > MAX_ROWS) throw new AppError('payload_too_large', `CSV has more than ${MAX_ROWS} rows`);
    const ragged = data.findIndex((row) => row.length !== header.length);
    if (ragged >= 0) {
      throw new AppError(
        'bad_request',
        `Row ${ragged + 2} has ${data[ragged]!.length} fields, expected ${header.length}`,
      );
    }

    const columns = inferColumns(header, data, delimiter);
    let rowCount: number;
    try {
      rowCount = await loadTable(pool, {
        schema,
        table: body.tableName,
        columns,
        records: toRecords(data, columns),
        replace: body.replace,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new AppError('bad_request', `Could not load the file: ${message}`, undefined, { cause: error });
    }

    if (owner) await admin.from('dataset_tables').delete().eq('id', owner.id);
    const { data: tableRow, error: tableError } = await admin.from('dataset_tables').insert({
      data_source_id: dataSourceId,
      table_name: body.tableName,
      row_count: rowCount,
      enabled: true,
      approved: false,
    }).select('id').single();
    if (tableError || !tableRow) throw new Error(`dataset_tables insert failed: ${tableError?.message}`);
    const { error: columnsError } = await admin.from('dataset_columns').insert(columns.map((column, index) => ({
      table_id: tableRow.id,
      column_name: column.name,
      ordinal: index + 1,
      data_type: column.type,
      description: column.header !== column.name ? column.header : null,
      null_ratio: rowCount > 0 ? column.nullCount / rowCount : 0,
    })));
    if (columnsError) throw new Error(`dataset_columns insert failed: ${columnsError.message}`);

    await admin.from('data_sources').update({ status: 'ready', status_detail: null }).eq('id', dataSourceId);
    await logEvent(admin, {
      action: 'data_source.ingest',
      actorId: userId,
      projectId: body.projectId,
      entity: 'dataset_table',
      entityId: tableRow.id,
      details: {
        dataSourceId,
        table: body.tableName,
        rows: rowCount,
        columns: columns.length,
        path: body.path,
        replace: body.replace,
      },
    });
    return jsonResponse({
      dataSourceId,
      tableId: tableRow.id,
      tableName: body.tableName,
      rowCount,
      columns: columns.map(({ name, type }) => ({ name, type })),
    });
  } catch (error) {
    const detail = error instanceof AppError ? error.message : `Ingest failed (request ${requestId})`;
    await admin.from('data_sources').update({ status: 'error', status_detail: detail }).eq('id', dataSourceId);
    throw error;
  }
}));
