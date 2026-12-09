/** Report visibility shared by run-report and export-report; mirrors `public.can_read_report`. */
import { AppError } from './errors.ts';
import { type ProjectRole, roleAtLeast } from './permissions.ts';

export interface ReportAccess {
  ownerId: string;
  isSaved: boolean;
}

export function canReadReport(role: ProjectRole | null, report: ReportAccess, userId: string): boolean {
  if (role === null) return false;
  return (report.isSaved && roleAtLeast(role, 'viewer')) ||
    (report.ownerId === userId && roleAtLeast(role, 'analyst')) ||
    role === 'project_admin';
}

/** Unreadable reports look like missing ones, so drafts do not leak their existence. */
export function assertCanReadReport(role: ProjectRole | null, report: ReportAccess, userId: string): void {
  if (!canReadReport(role, report, userId)) throw new AppError('not_found', 'Report not found');
}
