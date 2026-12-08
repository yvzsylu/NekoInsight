/**
 * SQL guard for model-written SQL (PROJECT.md §7.2 rules 1–4 + row cap).
 *
 * Parser: `libpg-query` — the real PostgreSQL 18 parser (libpg_query) compiled
 * to WASM. Chosen over pure-JS parsers (pgsql-ast-parser, node-sql-parser)
 * because it accepts exactly the grammar the server accepts (CTEs, FILTER,
 * WITHIN GROUP, window frames, LATERAL, GROUPING SETS) and returns the same
 * statement boundaries, so "one statement" means what Postgres means.
 *
 * Everything is allow-listed and fails closed: an unknown AST node type,
 * function, cast type or relation is a rejection. The executor still runs the
 * result in a read-only transaction under the project's reader role (defense
 * in depth); this guard is not the only barrier.
 */
import { parsePostgres } from './deps.ts';

export type GuardRule =
  | 'size'
  | 'parse'
  | 'single_statement'
  | 'select_only'
  | 'node'
  | 'relation'
  | 'function'
  | 'type'
  | 'sensitive';

export interface GuardTable {
  name: string;
  sensitiveColumns: string[];
}

export interface GuardContext {
  /** The project's data schema, e.g. `ds_a1b2c3d40001`. */
  schema: string;
  /** Enabled tables of the data source the report uses. */
  tables: GuardTable[];
  /** Project admins may read sensitive columns. */
  canSeeSensitive: boolean;
  /** Maximum rows returned; the wrapped query fetches rowCap + 1 to detect truncation. */
  rowCap: number;
}

export type GuardResult =
  | { ok: true; sql: string; statement: string; tables: string[] }
  | { ok: false; rule: GuardRule; message: string };

export const MAX_SQL_LENGTH = 20_000;

/** AST node types that may appear in an analytical SELECT. */
const ALLOWED_NODES = new Set([
  'SelectStmt',
  'ResTarget',
  'ColumnRef',
  'String',
  'Integer',
  'Float',
  'Boolean',
  'A_Star',
  'A_Const',
  'A_Expr',
  'A_ArrayExpr',
  'A_Indices',
  'A_Indirection',
  'BoolExpr',
  'BooleanTest',
  'NullTest',
  'CaseExpr',
  'CaseWhen',
  'CoalesceExpr',
  'MinMaxExpr',
  'RowExpr',
  'SubLink',
  'TypeCast',
  'FuncCall',
  'SQLValueFunction',
  'CollateClause',
  'SortBy',
  'WindowDef',
  'GroupingSet',
  'CommonTableExpr',
  'RangeVar',
  'RangeSubselect',
  'RangeFunction',
  'JoinExpr',
  'List',
]);

/** Functions a report may call (aggregate, window, date/time, string, math, conditional). */
const ALLOWED_FUNCTIONS = new Set([
  // aggregates
  'count',
  'sum',
  'avg',
  'min',
  'max',
  'any_value',
  'bool_and',
  'bool_or',
  'every',
  'array_agg',
  'string_agg',
  'json_agg',
  'jsonb_agg',
  'json_object_agg',
  'jsonb_object_agg',
  'stddev',
  'stddev_pop',
  'stddev_samp',
  'variance',
  'var_pop',
  'var_samp',
  'corr',
  'covar_pop',
  'covar_samp',
  'regr_slope',
  'regr_intercept',
  'regr_r2',
  'regr_count',
  'regr_avgx',
  'regr_avgy',
  'percentile_cont',
  'percentile_disc',
  'mode',
  // window
  'row_number',
  'rank',
  'dense_rank',
  'percent_rank',
  'cume_dist',
  'ntile',
  'lag',
  'lead',
  'first_value',
  'last_value',
  'nth_value',
  // date/time
  'date_trunc',
  'date_part',
  'extract',
  'date_bin',
  'age',
  'now',
  'make_date',
  'make_time',
  'make_timestamp',
  'make_timestamptz',
  'make_interval',
  'to_char',
  'to_date',
  'to_timestamp',
  'to_number',
  'timezone',
  'justify_days',
  'justify_hours',
  'justify_interval',
  'isfinite',
  'generate_series',
  'date_add',
  'date_subtract',
  // string
  'lower',
  'upper',
  'initcap',
  'length',
  'char_length',
  'character_length',
  'octet_length',
  'substring',
  'substr',
  'trim',
  'btrim',
  'ltrim',
  'rtrim',
  'replace',
  'translate',
  'concat',
  'concat_ws',
  'left',
  'right',
  'lpad',
  'rpad',
  'position',
  'strpos',
  'split_part',
  'starts_with',
  'reverse',
  'repeat',
  'format',
  'regexp_replace',
  'regexp_match',
  'regexp_like',
  'regexp_count',
  'regexp_substr',
  'overlay',
  'unaccent',
  // math
  'abs',
  'round',
  'ceil',
  'ceiling',
  'floor',
  'trunc',
  'sqrt',
  'cbrt',
  'power',
  'pow',
  'exp',
  'ln',
  'log',
  'log10',
  'mod',
  'sign',
  'div',
  'width_bucket',
  'random',
  'pi',
  'degrees',
  'radians',
  'gcd',
  'lcm',
  'scale',
  // conditional / arrays / json building
  'coalesce',
  'nullif',
  'greatest',
  'least',
  'array_length',
  'cardinality',
  'unnest',
  'array_position',
  'array_to_string',
  'string_to_array',
  'json_build_object',
  'jsonb_build_object',
  'json_build_array',
  'jsonb_build_array',
]);

/** Cast target types (last name part). `reg*` and other catalog types are not here on purpose. */
const ALLOWED_TYPES = new Set([
  'bool',
  'boolean',
  'int2',
  'int4',
  'int8',
  'smallint',
  'integer',
  'int',
  'bigint',
  'numeric',
  'decimal',
  'float4',
  'float8',
  'real',
  'text',
  'varchar',
  'bpchar',
  'char',
  'date',
  'time',
  'timetz',
  'timestamp',
  'timestamptz',
  'interval',
  'json',
  'jsonb',
  'uuid',
]);

/** Date/time value functions only; current_user and friends reveal role names. */
const ALLOWED_SQL_VALUE_FUNCTIONS = new Set([
  'SVFOP_CURRENT_DATE',
  'SVFOP_CURRENT_TIME',
  'SVFOP_CURRENT_TIME_N',
  'SVFOP_CURRENT_TIMESTAMP',
  'SVFOP_CURRENT_TIMESTAMP_N',
  'SVFOP_LOCALTIME',
  'SVFOP_LOCALTIME_N',
  'SVFOP_LOCALTIMESTAMP',
  'SVFOP_LOCALTIMESTAMP_N',
]);

type Node = Record<string, unknown>;

class Rejection extends Error {
  constructor(readonly rule: GuardRule, message: string) {
    super(message);
  }
}

const isObject = (value: unknown): value is Node =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

function names(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  return list.map((item) => (isObject(item) && isObject(item.String) ? String(item.String.sval ?? '') : '*'));
}

/** Byte-offset slice: libpg_query locations count UTF-8 bytes, not UTF-16 code units. */
function sliceBytes(sql: string, location: number, length: number | undefined): string {
  const bytes = new TextEncoder().encode(sql);
  const end = length ? location + length : bytes.length;
  return new TextDecoder().decode(bytes.slice(location, end)).trim();
}

class Checker {
  readonly referenced = new Set<string>();
  readonly #tables: Map<string, GuardTable>;
  readonly #sensitive: Set<string>;
  /** Names (table or alias) whose whole-row reference would expose sensitive columns. */
  readonly #sensitiveRowNames = new Set<string>();
  /** Single-name column refs; checked after the walk because FROM is visited after the target list. */
  readonly #bareRefs = new Set<string>();
  #usesStar = false;

  constructor(private readonly ctx: GuardContext) {
    this.#tables = new Map(ctx.tables.map((table) => [table.name, table]));
    this.#sensitive = ctx.canSeeSensitive ? new Set() : new Set(ctx.tables.flatMap((table) => table.sensitiveColumns));
  }

  check(statement: Node): void {
    this.#walk(statement, new Set());
    for (const name of this.#bareRefs) {
      if (this.#sensitiveRowNames.has(name)) {
        throw new Rejection('sensitive', `whole-row reference "${name}" would include sensitive columns`);
      }
    }
    if (this.#usesStar && !this.ctx.canSeeSensitive) {
      const exposed = [...this.referenced].filter((name) => (this.#tables.get(name)?.sensitiveColumns.length ?? 0) > 0);
      if (exposed.length > 0) {
        throw new Rejection('sensitive', `"*" would include sensitive columns of ${exposed.join(', ')}; list columns`);
      }
    }
  }

  #walk(value: unknown, scope: Set<string>): void {
    if (Array.isArray(value)) {
      for (const item of value) this.#walk(item, scope);
      return;
    }
    if (!isObject(value)) return;
    for (const [key, child] of Object.entries(value)) {
      if (key === 'intoClause') throw new Rejection('select_only', 'SELECT INTO is not allowed');
      if (/^[A-Z]/.test(key)) {
        if (!ALLOWED_NODES.has(key)) throw new Rejection('node', `${key} is not allowed in a report query`);
        this.#visit(key, child as Node, scope);
      } else {
        this.#walk(child, scope);
      }
    }
  }

  #visit(type: string, node: Node, scope: Set<string>): void {
    switch (type) {
      case 'SelectStmt':
        return this.#select(node, scope);
      case 'RangeVar':
        return this.#relation(node, scope);
      case 'FuncCall':
        this.#function(node);
        break;
      case 'TypeCast':
        this.#type(node.typeName);
        break;
      case 'SQLValueFunction':
        if (!ALLOWED_SQL_VALUE_FUNCTIONS.has(String(node.op))) {
          throw new Rejection('function', `${String(node.op).replace('SVFOP_', '').toLowerCase()} is not allowed`);
        }
        break;
      case 'ColumnRef':
        this.#column(node);
        break;
      case 'A_Expr':
        if (names(node.name).length > 1) throw new Rejection('function', 'schema-qualified operators are not allowed');
        break;
    }
    this.#walk(node, scope);
  }

  #select(node: Node, outer: Set<string>): void {
    const withClause = isObject(node.withClause) ? node.withClause : undefined;
    const scope = new Set(outer);
    if (withClause) {
      const ctes = (Array.isArray(withClause.ctes) ? withClause.ctes : [])
        .map((item) => (isObject(item) && isObject(item.CommonTableExpr) ? item.CommonTableExpr : undefined))
        .filter((cte): cte is Node => cte !== undefined);
      const recursive = withClause.recursive === true;
      const all = ctes.map((cte) => String(cte.ctename));
      ctes.forEach((cte, index) => {
        // Non-recursive CTEs only see earlier siblings, exactly like Postgres name resolution.
        const visible = new Set([...outer, ...(recursive ? all : all.slice(0, index))]);
        const query = cte.ctequery;
        if (!isObject(query) || !isObject(query.SelectStmt)) {
          throw new Rejection('select_only', `CTE "${String(cte.ctename)}" must be a SELECT`);
        }
        this.#walk(query, visible);
      });
      for (const name of all) scope.add(name);
    }
    const { withClause: _skip, ...rest } = node;
    this.#walk(rest, scope);
  }

  #relation(node: Node, scope: Set<string>): void {
    const name = String(node.relname ?? '');
    if (node.catalogname) throw new Rejection('relation', `cross-database reference "${name}" is not allowed`);
    if (node.schemaname) {
      if (node.schemaname !== this.ctx.schema) {
        throw new Rejection('relation', `schema "${String(node.schemaname)}" is not allowed; use the dataset tables`);
      }
    } else if (scope.has(name)) {
      return;
    }
    const table = this.#tables.get(name);
    if (!table) throw new Rejection('relation', `table "${name}" is not part of this dataset`);
    this.referenced.add(name);
    if (table.sensitiveColumns.length > 0 && !this.ctx.canSeeSensitive) {
      this.#sensitiveRowNames.add(name);
      const alias = isObject(node.alias) ? node.alias.aliasname : undefined;
      if (typeof alias === 'string') this.#sensitiveRowNames.add(alias);
    }
  }

  #function(node: Node): void {
    const parts = names(node.funcname);
    const fn = parts.at(-1) ?? '';
    if (parts.length > 2 || (parts.length === 2 && parts[0] !== 'pg_catalog')) {
      throw new Rejection('function', `function "${parts.join('.')}" is not allowed`);
    }
    if (!ALLOWED_FUNCTIONS.has(fn)) throw new Rejection('function', `function "${fn}" is not allowed`);
  }

  #type(typeName: unknown): void {
    const parts = isObject(typeName) ? names(typeName.names) : [];
    const type = parts.at(-1) ?? '';
    if (parts.length > 2 || (parts.length === 2 && parts[0] !== 'pg_catalog') || !ALLOWED_TYPES.has(type)) {
      throw new Rejection('type', `cast to "${parts.join('.')}" is not allowed`);
    }
  }

  #column(node: Node): void {
    const fields = Array.isArray(node.fields) ? node.fields : [];
    const last = fields.at(-1);
    if (isObject(last) && 'A_Star' in last) {
      this.#usesStar = true;
      return;
    }
    const parts = names(fields);
    const column = parts.at(-1) ?? '';
    if (this.#sensitive.has(column)) {
      throw new Rejection('sensitive', `column "${column}" is sensitive and not available for your role`);
    }
    if (parts.length === 1) this.#bareRefs.add(column);
  }
}

/** Validates one model-written statement and returns it wrapped with the row cap. */
export async function guardSql(sql: string, ctx: GuardContext): Promise<GuardResult> {
  if (sql.length === 0 || sql.length > MAX_SQL_LENGTH) {
    return { ok: false, rule: 'size', message: `SQL must be 1–${MAX_SQL_LENGTH} characters` };
  }
  if (sql.includes('\u0000')) return { ok: false, rule: 'parse', message: 'SQL contains a NUL character' };

  let tree: { stmts?: Array<{ stmt?: Node; stmt_location?: number; stmt_len?: number }> };
  try {
    tree = await parsePostgres(sql);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return { ok: false, rule: 'parse', message: `syntax error: ${message}` };
  }

  const stmts = tree.stmts ?? [];
  if (stmts.length !== 1) {
    return { ok: false, rule: 'single_statement', message: `expected exactly one statement, found ${stmts.length}` };
  }
  const [entry] = stmts;
  const stmt = entry?.stmt;
  if (!isObject(stmt) || !isObject(stmt.SelectStmt) || Object.keys(stmt).length !== 1) {
    const kind = isObject(stmt) ? Object.keys(stmt)[0] : 'unknown';
    return { ok: false, rule: 'select_only', message: `only SELECT is allowed, got ${kind}` };
  }

  const checker = new Checker(ctx);
  try {
    checker.check(stmt);
  } catch (error) {
    if (error instanceof Rejection) return { ok: false, rule: error.rule, message: error.message };
    throw error;
  }

  const statement = sliceBytes(sql, entry?.stmt_location ?? 0, entry?.stmt_len);
  const cap = Math.max(1, Math.floor(ctx.rowCap));
  // Newlines keep a trailing line comment in the statement from swallowing the wrapper.
  const wrapped = `select * from (\n${statement}\n) as nekoinsight_q limit ${cap + 1}`;
  return { ok: true, sql: wrapped, statement, tables: [...checker.referenced].sort() };
}
