/**
 * Contracts shared by the AI, the backend and both clients. Every body is a
 * strict object: unknown keys are rejected.
 */
import { z } from './deps.ts';

const uuid = z.uuid();
const blockId = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/, 'lowercase id');
const columnName = z.string().min(1).max(63);
const sqlText = z.string().min(1).max(20_000);

// ---------------------------------------------------------------------------
// ReportSpec (PROJECT.md §6.1)
// ---------------------------------------------------------------------------
export const KpiBlock = z.strictObject({
  id: blockId,
  type: z.literal('kpi'),
  label: z.string().min(1).max(120),
  sql: sqlText,
  valueColumn: columnName,
  format: z.enum(['number', 'currency', 'percent']),
  compareColumn: columnName.optional(),
});

export const ChartBlock = z.strictObject({
  id: blockId,
  type: z.literal('chart'),
  title: z.string().min(1).max(160),
  sql: sqlText,
  chart: z.enum(['line', 'bar', 'stacked_bar', 'area', 'pie']),
  x: columnName,
  y: z.array(columnName).min(1).max(8),
  series: columnName.optional(),
});

export const TableBlock = z.strictObject({
  id: blockId,
  type: z.literal('table'),
  title: z.string().min(1).max(160),
  sql: sqlText,
  columns: z.array(columnName).min(1).max(30).optional(),
});

export const ReportBlock = z.discriminatedUnion('type', [KpiBlock, ChartBlock, TableBlock]);
export type ReportBlock = z.infer<typeof ReportBlock>;

const ReportSpecBase = z.strictObject({
  title: z.string().min(1).max(160),
  question: z.string().min(1).max(2_000),
  dataSourceId: uuid,
  assumptions: z.array(z.string().min(1).max(300)).max(10),
  clarification: z
    .strictObject({
      question: z.string().min(1).max(300),
      options: z.array(z.string().min(1).max(120)).min(2).max(4),
    })
    .optional(),
  blocks: z.array(ReportBlock).max(8),
  narrative: z.string().max(6_000).optional(),
  suggestions: z.array(z.string().min(1).max(120)).max(4).optional(),
});

function checkSpec(spec: { clarification?: unknown; blocks: Array<{ id: string }> }, ctx: z.RefinementCtx): void {
  if (!spec.clarification && spec.blocks.length === 0) {
    ctx.addIssue({ code: 'custom', path: ['blocks'], message: 'a report needs blocks or a clarification' });
  }
  const ids = new Set<string>();
  for (const [i, block] of spec.blocks.entries()) {
    if (ids.has(block.id)) ctx.addIssue({ code: 'custom', path: ['blocks', i, 'id'], message: 'duplicate block id' });
    ids.add(block.id);
  }
}

export const ReportSpec = ReportSpecBase.superRefine(checkSpec);
/** What the planner returns: a spec before execution (no narrative or suggestions yet). */
export const PlannedSpec = ReportSpecBase.omit({ narrative: true, suggestions: true }).superRefine(checkSpec);
export type PlannedSpec = z.infer<typeof PlannedSpec>;
export type ReportSpec = z.infer<typeof ReportSpec>;

/** Narration output: the analysis text and 2–4 one-tap refinements. */
export const Narration = z.strictObject({
  narrative: z.string().min(1).max(4_000),
  suggestions: z.array(z.string().min(2).max(80)).min(2).max(4),
});
export type Narration = z.infer<typeof Narration>;

/** Whole-report refinement: the complete new spec plus a one-line summary of the change. */
export const RefinedSpec = z.strictObject({
  spec: PlannedSpec,
  changeSummary: z.string().min(1).max(160),
});
export type RefinedSpec = z.infer<typeof RefinedSpec>;

/** Block refinement: the replacement block plus a one-line summary. */
export const RefinedBlock = z.strictObject({
  block: ReportBlock,
  changeSummary: z.string().min(1).max(160),
});

/** Self-repair output: a corrected statement for one block. */
export const RepairedSql = z.strictObject({ sql: sqlText });

// ---------------------------------------------------------------------------
// Run progress (report_runs.steps) and results
// ---------------------------------------------------------------------------
export const StepKey = z.enum(['understand', 'plan', 'guard', 'execute', 'repair', 'narrate', 'save']);
export const RunStep = z.strictObject({
  key: StepKey,
  status: z.enum(['running', 'done', 'failed', 'skipped']),
  at: z.iso.datetime(),
  detail: z.string().max(300).optional(),
  durationMs: z.number().int().nonnegative().optional(),
});
export type RunStep = z.infer<typeof RunStep>;

export const BlockResult = z.strictObject({
  blockId,
  sql: sqlText,
  columns: z.array(z.strictObject({ name: z.string(), type: z.string() })),
  rows: z.array(z.record(z.string(), z.unknown())),
  rowCount: z.number().int().nonnegative(),
  truncated: z.boolean(),
  durationMs: z.number().int().nonnegative(),
  repairs: z.array(z.strictObject({ error: z.string().max(500), sql: sqlText })).max(2),
  error: z.string().max(500).optional(),
});
export type BlockResult = z.infer<typeof BlockResult>;

// ---------------------------------------------------------------------------
// Request bodies
// ---------------------------------------------------------------------------
const question = z.string().trim().min(3).max(2_000);
const instruction = z.string().trim().min(2).max(2_000);

export const ReportAgentRequest = z.discriminatedUnion('action', [
  z.strictObject({ action: z.literal('create'), projectId: uuid, question }),
  z.strictObject({ action: z.literal('refine'), reportId: uuid, instruction }),
  z.strictObject({ action: z.literal('refine_block'), reportId: uuid, blockId, instruction }),
  z.strictObject({ action: z.literal('revert'), reportId: uuid, version: z.number().int().min(1) }),
  z.strictObject({ action: z.literal('answer_clarification'), reportId: uuid, answer: instruction }),
]);
export type ReportAgentRequest = z.infer<typeof ReportAgentRequest>;

export const RunReportRequest = z.strictObject({
  reportId: uuid,
  version: z.number().int().min(1).optional(),
  /** Secret mode only: the schedule whose owner the run acts for. */
  scheduleId: uuid.optional(),
  /** Write a fresh narrative with the fast model (default); false only refreshes the numbers. */
  narrate: z.boolean().default(true),
});
export type RunReportRequest = z.infer<typeof RunReportRequest>;

export const ExportReportRequest = z.strictObject({ runId: uuid, blockId });
export type ExportReportRequest = z.infer<typeof ExportReportRequest>;

export const IngestFileRequest = z.strictObject({
  projectId: uuid,
  /** Storage path inside the `uploads` bucket: `<projectId>/<file>.csv` */
  path: z.string().min(3).max(300).regex(/^[0-9a-f-]{36}\/[\w.\- ]+\.csv$/i, 'must be <projectId>/<name>.csv'),
  dataSourceName: z.string().trim().min(1).max(200),
  tableName: z
    .string()
    .regex(/^[a-z][a-z0-9_]{0,62}$/, 'snake_case table name')
    .refine((name) => !name.startsWith('pg_') && name !== 'nekoinsight_q', 'reserved table name'),
  /** Overwrite an existing table of the same data source. */
  replace: z.boolean().default(false),
});
export type IngestFileRequest = z.infer<typeof IngestFileRequest>;

export const ProfileSourceRequest = z.strictObject({ dataSourceId: uuid });
export type ProfileSourceRequest = z.infer<typeof ProfileSourceRequest>;

export const ConnectSourceRequest = z.strictObject({
  projectId: uuid,
  name: z.string().trim().min(1).max(200),
  connectionUrl: z.string().min(10).max(1_000).regex(/^postgres(ql)?:\/\//, 'postgres:// URL'),
  schema: z.string().regex(/^[a-z_][a-z0-9_]{0,62}$/).default('public'),
});
export type ConnectSourceRequest = z.infer<typeof ConnectSourceRequest>;

const orgRole = z.enum(['owner', 'admin', 'member']);
const projectRole = z.enum(['viewer', 'analyst', 'project_admin']);

export const AdminRequest = z.discriminatedUnion('action', [
  z.strictObject({
    action: z.literal('invite_user'),
    email: z.email(),
    fullName: z.string().trim().min(1).max(200).optional(),
    orgRole: orgRole.default('member'),
  }),
  z.strictObject({ action: z.literal('set_org_role'), userId: uuid, orgRole }),
  z.strictObject({ action: z.literal('grant_project_role'), userId: uuid, projectId: uuid, role: projectRole }),
  z.strictObject({ action: z.literal('revoke_project_role'), userId: uuid, projectId: uuid }),
  z.strictObject({ action: z.literal('deactivate_user'), userId: uuid }),
]);
export type AdminRequest = z.infer<typeof AdminRequest>;

// ---------------------------------------------------------------------------
// Responses
// ---------------------------------------------------------------------------
export const ReportAgentResponse = z.strictObject({ reportId: uuid, version: z.number().int().min(1), runId: uuid });
export type ReportAgentResponse = z.infer<typeof ReportAgentResponse>;
