import type { SupabaseClient } from '@supabase/supabase-js';
import { blockTitleOf } from './blocks';
import { type BlockResult, ReportRun, type ReportBlock, ReportSpec, RUN_COLUMNS } from './schema';

export interface VersionEntry {
  version: number;
  instruction: string;
  changeSummary: string | null;
  createdAt: string;
  createdBy: string | null;
}

/** All versions of a report, newest first. */
export async function loadVersions(supabase: SupabaseClient, reportId: string): Promise<VersionEntry[]> {
  const { data } = await supabase
    .from('report_versions')
    .select('version, instruction, change_summary, created_at, profiles(full_name, email)')
    .eq('report_id', reportId)
    .order('version', { ascending: false });
  return (data ?? []).map((row) => {
    const author = row.profiles as { full_name: string | null; email: string } | { full_name: string | null; email: string }[] | null;
    const person = Array.isArray(author) ? author[0] : author;
    return {
      version: row.version as number,
      instruction: row.instruction as string,
      changeSummary: (row.change_summary as string | null) ?? null,
      createdAt: row.created_at as string,
      createdBy: person ? person.full_name ?? person.email : null,
    };
  });
}

export interface VersionSnapshot {
  version: number;
  spec: ReportSpec;
  results: Map<string, BlockResult>;
}

/** A version's spec with the results of its latest successful run. */
export async function loadSnapshot(supabase: SupabaseClient, reportId: string, version: number): Promise<VersionSnapshot | null> {
  const [specRes, runRes] = await Promise.all([
    supabase.from('report_versions').select('spec').eq('report_id', reportId).eq('version', version).maybeSingle(),
    supabase.from('report_runs').select(RUN_COLUMNS).eq('report_id', reportId).eq('version', version).eq('status', 'succeeded')
      .order('created_at', { ascending: false }).limit(1).maybeSingle(),
  ]);
  const spec = ReportSpec.safeParse(specRes.data?.spec);
  if (!spec.success) return null;
  const run = ReportRun.safeParse(runRes.data);
  const blocks = run.success ? run.data.result?.blocks ?? [] : [];
  return { version, spec: spec.data, results: new Map(blocks.map((r) => [r.blockId, r])) };
}

export type BlockChange = 'added' | 'removed' | 'changed' | 'same';

export interface SpecDiff {
  titleChanged: boolean;
  blocks: Array<{ id: string; title: string; change: BlockChange }>;
  assumptionsAdded: string[];
  assumptionsRemoved: string[];
}

const normalizeSql = (sql: string) => sql.replace(/;\s*$/, '').replace(/\s+/g, ' ').trim().toLowerCase();

function sameBlock(a: ReportBlock, b: ReportBlock): boolean {
  if (a.type !== b.type || normalizeSql(a.sql) !== normalizeSql(b.sql) || blockTitleOf(a) !== blockTitleOf(b)) return false;
  if (a.type === 'chart' && b.type === 'chart') {
    return a.chart === b.chart && a.x === b.x && a.series === b.series && a.y.join() === b.y.join();
  }
  if (a.type === 'kpi' && b.type === 'kpi') {
    return a.valueColumn === b.valueColumn && a.format === b.format && a.compareColumn === b.compareColumn;
  }
  if (a.type === 'table' && b.type === 'table') return (a.columns ?? []).join() === (b.columns ?? []).join();
  return true;
}

/** What changed from version `from` to version `to`, block by block (matched by id). */
export function diffSpecs(from: ReportSpec, to: ReportSpec): SpecDiff {
  const before = new Map(from.blocks.map((b) => [b.id, b]));
  const after = new Map(to.blocks.map((b) => [b.id, b]));
  const blocks: SpecDiff['blocks'] = [
    ...to.blocks.map((b) => {
      const old = before.get(b.id);
      return { id: b.id, title: blockTitleOf(b), change: (!old ? 'added' : sameBlock(old, b) ? 'same' : 'changed') as BlockChange };
    }),
    ...from.blocks.filter((b) => !after.has(b.id)).map((b) => ({ id: b.id, title: blockTitleOf(b), change: 'removed' as const })),
  ];
  return {
    titleChanged: from.title !== to.title,
    blocks,
    assumptionsAdded: to.assumptions.filter((a) => !from.assumptions.includes(a)),
    assumptionsRemoved: from.assumptions.filter((a) => !to.assumptions.includes(a)),
  };
}

/** The two versions to compare, older first; defaults to the previous and the current one. */
export function comparePair(versions: number[], a?: number, b?: number): [number, number] | null {
  const known = new Set(versions);
  const sorted = [...versions].sort((x, y) => x - y);
  if (a !== undefined && b !== undefined && a !== b && known.has(a) && known.has(b)) return a < b ? [a, b] : [b, a];
  if (sorted.length < 2) return null;
  return [sorted.at(-2)!, sorted.at(-1)!];
}
