/** Read-only verification and table listing for an external PostgreSQL source. */
import type { Sql } from '../_shared/deps.ts';

export interface ExternalColumn {
  name: string;
  dataType: string;
  ordinal: number;
}

export interface ExternalTable {
  name: string;
  rowEstimate: number | null;
  columns: ExternalColumn[];
}

export type ReadOnlyVerdict = { ok: true } | { ok: false; reasons: string[] };

const MAX_TABLES = 200;

class ProbeSucceeded extends Error {}

/** Tries a CREATE TABLE inside a transaction that is always rolled back. */
async function canCreateTable(sql: Sql, schema: string): Promise<boolean> {
  try {
    await sql.begin(async (tx) => {
      await tx.unsafe(`create table "${schema.replaceAll('"', '""')}".nekoinsight_write_probe (x int)`);
      throw new ProbeSucceeded();
    });
    return false;
  } catch (error) {
    return error instanceof ProbeSucceeded;
  }
}

/**
 * The connecting user must not be able to change anything: no superuser or
 * role/database creation, no write privilege on any table of the schema, no
 * CREATE on the schema or database, and an actual DDL attempt inside an
 * always-rolled-back transaction must fail.
 */
export async function verifyReadOnly(sql: Sql, schema: string): Promise<ReadOnlyVerdict> {
  const reasons: string[] = [];
  const [role] = await sql`
    select rolsuper, rolcreaterole, rolcreatedb, rolbypassrls
    from pg_catalog.pg_roles where rolname = current_user`;
  if (!role) return { ok: false, reasons: ['cannot read the current role'] };
  if (role.rolsuper) reasons.push('user is a superuser');
  if (role.rolcreaterole) reasons.push('user can create roles');
  if (role.rolcreatedb) reasons.push('user can create databases');
  if (role.rolbypassrls) reasons.push('user bypasses row level security');

  const [schemaRow] = await sql`
    select has_schema_privilege(current_user, n.oid, 'CREATE') as can_create,
           has_schema_privilege(current_user, n.oid, 'USAGE') as can_use,
           has_database_privilege(current_user, current_database(), 'CREATE') as can_create_schema
    from pg_catalog.pg_namespace n where n.nspname = ${schema}`;
  if (!schemaRow) return { ok: false, reasons: [`schema "${schema}" does not exist`] };
  if (!schemaRow.can_use) reasons.push(`no USAGE on schema "${schema}"`);
  if (schemaRow.can_create) reasons.push(`user can create objects in "${schema}"`);
  if (schemaRow.can_create_schema) reasons.push('user can create schemas in the database');

  const writable = await sql`
    select c.relname from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = ${schema} and c.relkind in ('r', 'p', 'v', 'f')
      and has_table_privilege(current_user, c.oid, 'INSERT, UPDATE, DELETE, TRUNCATE')
    limit 5`;
  if (writable.length > 0) reasons.push(`user can write to ${writable.map((r) => r.relname).join(', ')}`);

  if (reasons.length === 0 && (await canCreateTable(sql, schema))) {
    reasons.push(`user could create a table in "${schema}"`);
  }
  return reasons.length === 0 ? { ok: true } : { ok: false, reasons };
}

/** Tables and views the user can read in the schema, with planner row estimates. */
export async function listTables(sql: Sql, schema: string): Promise<ExternalTable[]> {
  const tables = await sql`
    select c.relname as name, case when c.reltuples < 0 then null else c.reltuples::bigint end as estimate
    from pg_catalog.pg_class c
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = ${schema} and c.relkind in ('r', 'p', 'v', 'm', 'f')
      and has_table_privilege(current_user, c.oid, 'SELECT')
      and c.relname ~ '^[a-z_][a-z0-9_]{0,62}$'
    order by c.relname
    limit ${MAX_TABLES}`;
  if (tables.length === 0) return [];
  const columns = await sql`
    select table_name, column_name, data_type, ordinal_position::int as ordinal
    from information_schema.columns
    where table_schema = ${schema} and table_name in ${sql(tables.map((t) => t.name as string))}
    order by table_name, ordinal_position`;
  return tables.map((table) => ({
    name: table.name as string,
    rowEstimate: table.estimate === null ? null : Number(table.estimate),
    columns: columns
      .filter((c) => c.table_name === table.name)
      .map((c) => ({ name: c.column_name as string, dataType: c.data_type as string, ordinal: c.ordinal as number })),
  }));
}
