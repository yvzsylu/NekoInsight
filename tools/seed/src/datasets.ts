import { readdir, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { DEMO_PROJECTS } from './demo.ts';

export interface DatasetFile {
  projectId: string;
  projectName: string;
  tableName: string;
  path: string;
  storagePath: string;
}

/** Every generated CSV of the demo datasets, mapped to its project and storage path. */
export async function demoDatasetFiles(datasetsRoot: string): Promise<DatasetFile[]> {
  const files: DatasetFile[] = [];
  for (const project of Object.values(DEMO_PROJECTS)) {
    const dir = join(datasetsRoot, project.dataset);
    const names = (await readdir(dir)).filter((name) => name.endsWith('.csv')).sort();
    if (names.length === 0) throw new Error(`no CSV files in ${dir}; run npm run datagen first`);
    for (const name of names) {
      files.push({
        projectId: project.id,
        projectName: project.name,
        tableName: basename(name, '.csv'),
        path: join(dir, name),
        storagePath: `${project.id}/${name}`,
      });
    }
  }
  return files;
}

export function dataSourceName(projectName: string): string {
  return `${projectName} demo data`;
}

export interface IngestDeps {
  url: string;
  secretKey: string;
  publishableKey: string;
  adminEmail: string;
  password: string;
}

export async function adminAccessToken(deps: IngestDeps): Promise<string> {
  const client = createClient(deps.url, deps.publishableKey, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInWithPassword({ email: deps.adminEmail, password: deps.password });
  if (error || !data.session) throw new Error(`admin sign-in failed: ${error?.message}`);
  return data.session.access_token;
}

async function upload(storage: SupabaseClient, file: DatasetFile): Promise<void> {
  const body = await readFile(file.path);
  const { error } = await storage.storage.from('uploads').upload(file.storagePath, body, {
    contentType: 'text/csv',
    upsert: true,
  });
  if (error) throw new Error(`upload ${file.storagePath} failed: ${error.message}`);
}

/**
 * Uploads each CSV and ingests it through the `ingest-file` Edge Function as
 * the demo org owner, so the demo goes through the same permission checks and
 * audit trail as a real upload. Re-running replaces the tables.
 */
export async function ingestDemoDatasets(deps: IngestDeps, files: DatasetFile[]): Promise<void> {
  const storage = createClient(deps.url, deps.secretKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const token = await adminAccessToken(deps);
  for (const file of files) {
    await upload(storage, file);
    const response = await fetch(`${deps.url}/functions/v1/ingest-file`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, apikey: deps.publishableKey, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        projectId: file.projectId,
        path: file.storagePath,
        dataSourceName: dataSourceName(file.projectName),
        tableName: file.tableName,
        replace: true,
      }),
    });
    const text = await response.text();
    if (response.status === 404 || response.status === 503) {
      throw new Error(`ingest-file is not being served (${response.status}); start it with make functions`);
    }
    if (!response.ok) throw new Error(`ingest ${file.storagePath} failed: ${response.status} ${text}`);
    const result = JSON.parse(text) as { rowCount: number; columns: unknown[] };
    console.log(`  ${file.projectName.padEnd(12)} ${file.tableName.padEnd(16)} ${String(result.rowCount).padStart(7)} rows`);
  }
}
