import type { RunStatus } from './schema';

export interface LibraryReport {
  id: string;
  title: string;
  ownerId: string;
  ownerName: string;
  isSaved: boolean;
  currentVersion: number;
  updatedAt: string;
  lastRun: { status: RunStatus; at: string; trigger: 'user' | 'schedule' } | null;
}

export type OwnerFilter = 'all' | 'mine' | 'saved';

/** Search folding: Turkish lower case, accents dropped, and dotless ı treated as i ("IZMIR" finds "İzmir"). */
const fold = (text: string) => text.toLocaleLowerCase('tr').replace(/ı/g, 'i').normalize('NFD').replace(/\p{M}/gu, '');

/** Search over title and owner (case and accent insensitive, Turkish casing), plus the owner filter. */
export function filterLibrary(reports: LibraryReport[], query: string, owner: OwnerFilter, userId: string): LibraryReport[] {
  const terms = fold(query).split(/\s+/).filter(Boolean);
  return reports.filter((r) => {
    if (owner === 'mine' && r.ownerId !== userId) return false;
    if (owner === 'saved' && !r.isSaved) return false;
    const haystack = fold(`${r.title} ${r.ownerName}`);
    return terms.every((term) => haystack.includes(term));
  });
}

/** The latest run per report from runs ordered newest first. */
export function latestRunByReport<T extends { report_id: string }>(runs: T[]): Map<string, T> {
  const latest = new Map<string, T>();
  for (const run of runs) if (!latest.has(run.report_id)) latest.set(run.report_id, run);
  return latest;
}
