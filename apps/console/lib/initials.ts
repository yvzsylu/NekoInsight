/** Two-letter avatar initials from a name, else from the e-mail address (Turkish casing). */
export function initials(user: { name: string | null; email: string }): string {
  const source = user.name?.trim() || user.email;
  const parts = source.split(/[\s@.]+/).filter(Boolean);
  return (parts.length > 1 ? parts[0]![0]! + parts[1]![0]! : source.slice(0, 2)).toLocaleUpperCase('tr');
}
