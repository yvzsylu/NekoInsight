/** A tiny SQL tokenizer for read-only syntax highlighting (no HTML is ever built from it). */
export type SqlTokenKind = 'keyword' | 'function' | 'string' | 'number' | 'comment' | 'operator' | 'plain';
export interface SqlToken {
  kind: SqlTokenKind;
  text: string;
}

const KEYWORDS = new Set(
  ('select from where group by order having limit offset join left right inner outer full cross on as and or not in ' +
    'is null like ilike between case when then else end with distinct union all except intersect asc desc nulls first ' +
    'last over partition rows range preceding following current row filter interval date timestamp true false using ' +
    'lateral exists any some cast')
    .split(' '),
);

const PATTERN =
  /(--[^\n]*|\/\*[\s\S]*?\*\/)|('(?:[^']|'')*')|("(?:[^"]|"")*")|(\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)(?=\s*\()|([A-Za-z_][A-Za-z0-9_]*)|(::|<>|!=|<=|>=|\|\||[=<>+\-*/%,;().])|(\s+)|(.)/g;

export function tokenizeSql(sql: string): SqlToken[] {
  const tokens: SqlToken[] = [];
  for (const m of sql.matchAll(PATTERN)) {
    const [text, comment, string, quoted, number, fn, word, op] = m;
    const kind: SqlTokenKind = comment
      ? 'comment'
      : string
      ? 'string'
      : quoted
      ? 'plain'
      : number
      ? 'number'
      : fn
      ? (KEYWORDS.has(fn.toLowerCase()) ? 'keyword' : 'function')
      : word
      ? (KEYWORDS.has(word.toLowerCase()) ? 'keyword' : 'plain')
      : op
      ? 'operator'
      : 'plain';
    const last = tokens.at(-1);
    if (last && last.kind === kind && kind === 'plain') last.text += text;
    else tokens.push({ kind, text });
  }
  return tokens;
}
