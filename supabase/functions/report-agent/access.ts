import { AppError } from '../_shared/errors.ts';
import type { ProjectRole } from '../_shared/permissions.ts';

/** Changing a report (refine, revert, clarify) is for its owner or a project admin. */
export function assertCanChange(role: ProjectRole, report: { ownerId: string }, userId: string): void {
  if (role !== 'project_admin' && report.ownerId !== userId) {
    throw new AppError('forbidden', 'Only the owner or a project admin can change this report');
  }
}
