/** Toggles a version in a compare selection of at most two (the oldest pick drops out). */
export function toggleCompare(selected: number[], version: number): number[] {
  if (selected.includes(version)) return selected.filter((v) => v !== version);
  return [...selected, version].slice(-2);
}

export function compareHref(reportId: string, selected: number[]): string | null {
  if (selected.length !== 2) return null;
  const [a, b] = [...selected].sort((x, y) => x - y);
  return `/reports/${reportId}/compare?a=${a}&b=${b}`;
}
