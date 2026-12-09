import { blockTitleOf } from './blocks';
import type { ReportSpec } from './schema';

/**
 * verified_queries rows for the picked blocks. With several blocks each question names its
 * block, so the planner can tell the examples apart.
 */
export function promotionRows(
  spec: ReportSpec,
  blockIds: string[],
  question: string,
  owner: { projectId: string; userId: string },
): Array<{ project_id: string; question: string; sql: string; created_by: string }> {
  const blocks = spec.blocks.filter((b) => blockIds.includes(b.id));
  return blocks.map((b) => ({
    project_id: owner.projectId,
    question: blocks.length > 1 ? `${question.trim()} — ${blockTitleOf(b)}` : question.trim(),
    sql: b.sql.trim().replace(/;\s*$/, ''),
    created_by: owner.userId,
  }));
}
