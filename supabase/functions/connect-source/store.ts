import type { Sql } from '../_shared/deps.ts';
import type { ExternalTable } from './inspect.ts';

export interface StoreOptions {
  dataSourceId: string;
  projectId: string;
  name: string;
  schema: string;
  connectionUrl: string;
  userId: string;
  tables: ExternalTable[];
}

export function vaultSecretName(dataSourceId: string): string {
  return `data_source_${dataSourceId.replaceAll('-', '')}`;
}

/**
 * Saves the connection URL in Vault and the data source with its dictionary
 * in one transaction (all or nothing). The URL never leaves the database again
 * except through `loadVaultSecret` inside the executor.
 */
export async function storeExternalSource(pool: Sql, options: StoreOptions): Promise<void> {
  const secretName = vaultSecretName(options.dataSourceId);
  await pool.begin(async (tx) => {
    await tx`select vault.create_secret(${options.connectionUrl}, ${secretName}, ${`External PostgreSQL for data source ${options.dataSourceId}`})`;
    await tx`
      insert into public.data_sources (id, project_id, kind, name, schema_name, vault_secret_name, status, created_by)
      values (${options.dataSourceId}, ${options.projectId}, 'postgres', ${options.name}, ${options.schema}, ${secretName}, 'ready', ${options.userId})`;
    for (const table of options.tables) {
      const [row] = await tx`
        insert into public.dataset_tables (data_source_id, table_name, row_count, enabled, approved)
        values (${options.dataSourceId}, ${table.name}, ${table.rowEstimate}, true, false)
        returning id`;
      if (table.columns.length === 0) continue;
      await tx`insert into public.dataset_columns ${
        tx(
          table.columns.map((c) => ({
            table_id: row!.id,
            column_name: c.name,
            ordinal: c.ordinal,
            data_type: c.dataType,
          })),
        )
      }`;
    }
  });
}
