import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { SupabaseClient } from '@supabase/supabase-js';
import { dataSourceName } from './datasets.ts';

export interface DatasetDictionary {
  slug: string;
  tables: Array<{ name: string; description: string; columns: Array<{ name: string; description: string; sensitive: boolean }> }>;
  questions: string[];
}

export async function readDictionary(datasetsRoot: string, slug: string): Promise<DatasetDictionary> {
  return JSON.parse(await readFile(join(datasetsRoot, slug, 'dictionary.json'), 'utf8')) as DatasetDictionary;
}

/** Curated questions first (they reveal the planted insights), then AI ones, max 10, no duplicates. */
export function mergeQuestions(curated: string[], ai: string[], max = 10): string[] {
  const seen = new Set<string>();
  const merged: string[] = [];
  for (const question of [...curated, ...ai]) {
    const key = question.trim().toLocaleLowerCase('tr');
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(question.trim());
    if (merged.length === max) break;
  }
  return merged;
}

export async function dataSourceId(admin: SupabaseClient, projectId: string, projectName: string): Promise<string> {
  const { data, error } = await admin.from('data_sources').select('id')
    .eq('project_id', projectId).eq('name', dataSourceName(projectName)).single();
  if (error || !data) throw new Error(`data source for ${projectName} not found: ${error?.message}`);
  return data.id as string;
}

export async function profileSource(url: string, publishableKey: string, token: string, id: string): Promise<{ model: string; sensitive: number }> {
  const response = await fetch(`${url}/functions/v1/profile-source`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, apikey: publishableKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({ dataSourceId: id }),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`profile-source failed: ${response.status} ${text}`);
  return JSON.parse(text) as { model: string; sensitive: number };
}

/**
 * Demo projects only: applies the curated dictionary as if a project admin
 * reviewed the AI draft — human descriptions, exact sensitive flags, approval
 * of tables and AI metrics, and starter questions led by the insight questions.
 */
export async function approveDemoDictionary(admin: SupabaseClient, projectId: string, sourceId: string, dictionary: DatasetDictionary): Promise<void> {
  const { data: tables, error } = await admin.from('dataset_tables').select('id, table_name').eq('data_source_id', sourceId);
  if (error || !tables) throw new Error(`dataset_tables read failed: ${error?.message}`);
  const ids = new Map(tables.map((t) => [t.table_name as string, t.id as string]));
  for (const table of dictionary.tables) {
    const tableId = ids.get(table.name);
    if (!tableId) throw new Error(`table ${table.name} missing from the data source`);
    const update = await admin.from('dataset_tables').update({ description: table.description, approved: true }).eq('id', tableId);
    if (update.error) throw new Error(update.error.message);
    for (const column of table.columns) {
      const result = await admin.from('dataset_columns')
        .update({ description: column.description, is_sensitive: column.sensitive })
        .eq('table_id', tableId).eq('column_name', column.name);
      if (result.error) throw new Error(result.error.message);
    }
  }
  const metrics = await admin.from('metrics').update({ approved: true }).eq('project_id', projectId).eq('ai_suggested', true);
  if (metrics.error) throw new Error(metrics.error.message);

  const { data: existing } = await admin.from('starter_questions').select('question').eq('project_id', projectId).order('created_at');
  const questions = mergeQuestions(dictionary.questions, (existing ?? []).map((q) => q.question as string));
  await admin.from('starter_questions').delete().eq('project_id', projectId);
  const insert = await admin.from('starter_questions').insert(questions.map((question) => ({ project_id: projectId, question })));
  if (insert.error) throw new Error(insert.error.message);
}
