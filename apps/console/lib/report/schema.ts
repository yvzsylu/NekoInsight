import { z } from 'zod';

/**
 * Client-side copies of the report contracts (supabase/functions/_shared/schemas.ts).
 * JSON from the database is parsed with these before rendering; unknown keys are tolerated
 * so an older console keeps working when the backend adds fields.
 */
export const KpiBlock = z.object({
  id: z.string(),
  type: z.literal('kpi'),
  label: z.string(),
  sql: z.string(),
  valueColumn: z.string(),
  format: z.enum(['number', 'currency', 'percent']),
  compareColumn: z.string().optional(),
});

export const ChartBlock = z.object({
  id: z.string(),
  type: z.literal('chart'),
  title: z.string(),
  sql: z.string(),
  chart: z.enum(['line', 'bar', 'stacked_bar', 'area', 'pie']),
  x: z.string(),
  y: z.array(z.string()).min(1),
  series: z.string().optional(),
});

export const TableBlock = z.object({
  id: z.string(),
  type: z.literal('table'),
  title: z.string(),
  sql: z.string(),
  columns: z.array(z.string()).optional(),
});

export const ReportBlock = z.discriminatedUnion('type', [KpiBlock, ChartBlock, TableBlock]);
export type ReportBlock = z.infer<typeof ReportBlock>;
export type KpiBlock = z.infer<typeof KpiBlock>;
export type ChartBlock = z.infer<typeof ChartBlock>;
export type TableBlock = z.infer<typeof TableBlock>;

export const ReportSpec = z.object({
  title: z.string(),
  question: z.string(),
  dataSourceId: z.string().optional(),
  assumptions: z.array(z.string()).default([]),
  clarification: z.object({ question: z.string(), options: z.array(z.string()) }).optional(),
  blocks: z.array(ReportBlock).default([]),
  narrative: z.string().optional(),
  suggestions: z.array(z.string()).optional(),
});
export type ReportSpec = z.infer<typeof ReportSpec>;

export const StepKey = z.enum(['understand', 'plan', 'guard', 'execute', 'repair', 'narrate', 'save']);
export type StepKey = z.infer<typeof StepKey>;
export const RunStep = z.object({
  key: StepKey,
  status: z.enum(['running', 'done', 'failed', 'skipped']),
  at: z.string(),
  detail: z.string().optional(),
  durationMs: z.number().optional(),
});
export type RunStep = z.infer<typeof RunStep>;

export const BlockResult = z.object({
  blockId: z.string(),
  sql: z.string(),
  columns: z.array(z.object({ name: z.string(), type: z.string() })),
  rows: z.array(z.record(z.string(), z.unknown())),
  rowCount: z.number(),
  truncated: z.boolean(),
  durationMs: z.number(),
  repairs: z.array(z.object({ error: z.string(), sql: z.string() })).default([]),
  error: z.string().optional(),
});
export type BlockResult = z.infer<typeof BlockResult>;

export const RunStatus = z.enum(['queued', 'running', 'needs_clarification', 'succeeded', 'failed']);
export type RunStatus = z.infer<typeof RunStatus>;

/** A report_runs row as the console reads it. */
export const ReportRun = z.object({
  id: z.string(),
  version: z.number(),
  status: RunStatus,
  steps: z.array(RunStep).catch([]),
  /** Reruns store a fresh narrative with the results; agent runs keep it in the version spec. */
  result: z.object({
    blocks: z.array(BlockResult),
    narrative: z.string().optional(),
    suggestions: z.array(z.string()).optional(),
  }).nullable().catch(null),
  duration_ms: z.number().nullable(),
  llm_tokens: z.number().nullable(),
  rows_read: z.number().nullable(),
  error: z.string().nullable(),
  created_at: z.string(),
  finished_at: z.string().nullable(),
});
export type ReportRun = z.infer<typeof ReportRun>;

export const RUN_COLUMNS = 'id, version, status, steps, result, duration_ms, llm_tokens, rows_read, error, created_at, finished_at';

export const isActive = (status: RunStatus) => status === 'queued' || status === 'running';
