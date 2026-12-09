'use client';

import {
  type ColumnDef,
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_text,
  tableFeatures,
  useTable,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { formatCell, isNumericType, toNumber } from '@/lib/report/format';
import type { BlockResult } from '@/lib/report/schema';
import { cn } from '@/lib/utils';

type Row = Record<string, unknown>;

const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text },
});
const helper = createColumnHelper<typeof features, Row>();

/** Sortable result table; numeric columns sort numerically and align right. */
export function TableView({ result, columns }: { result: BlockResult; columns?: string[] }) {
  const t = useTranslations('report');
  const shown = useMemo(
    () => (columns?.length ? result.columns.filter((c) => columns.includes(c.name)) : result.columns),
    [columns, result.columns],
  );
  const defs = useMemo(
    () =>
      helper.columns(
        shown.map((column) =>
          helper.accessor((row) => row[column.name], {
            id: column.name,
            header: column.name,
            cell: (info) => formatCell(info.getValue(), column.type),
            ...(isNumericType(column.type)
              ? { sortFn: (a, b, id) => (toNumber(a.getValue(id)) ?? -Infinity) - (toNumber(b.getValue(id)) ?? -Infinity) }
              : { sortFn: 'alphanumeric' as const }),
          })
        ) as ColumnDef<typeof features, Row>[],
      ),
    [shown],
  );
  const table = useTable({ features, columns: defs, data: result.rows });
  const numeric = new Set(shown.filter((c) => isNumericType(c.type)).map((c) => c.name));

  return (
    <div className="max-h-[28rem] overflow-auto rounded-[10px] border border-border">
      <table className="w-full border-collapse text-sm">
        <thead className="sticky top-0 bg-muted/80 backdrop-blur">
          {table.getHeaderGroups().map((group) => (
            <tr key={group.id}>
              {group.headers.map((header) => {
                const sorted = header.column.getIsSorted();
                return (
                  <th
                    key={header.id}
                    scope="col"
                    aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'}
                    className={cn('px-3 py-2 font-medium whitespace-nowrap text-muted-foreground', numeric.has(header.column.id) ? 'text-right' : 'text-left')}
                  >
                    <button
                      type="button"
                      onClick={header.column.getToggleSortingHandler()}
                      className="inline-flex items-center gap-1 rounded-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
                      title={sorted === 'asc' ? t('sortDesc') : t('sortAsc')}
                    >
                      <table.FlexRender header={header} />
                      {sorted === 'asc' ? <ArrowUp className="size-3" aria-hidden /> : sorted === 'desc'
                        ? <ArrowDown className="size-3" aria-hidden />
                        : <ArrowUpDown className="size-3 opacity-40" aria-hidden />}
                    </button>
                  </th>
                );
              })}
            </tr>
          ))}
        </thead>
        <tbody>
          {table.getRowModel().rows.map((row) => (
            <tr key={row.id} className="border-t border-border hover:bg-muted/40">
              {row.getAllCells().map((cell) => (
                <td
                  key={cell.id}
                  className={cn('px-3 py-2 whitespace-nowrap', numeric.has(cell.column.id) && 'text-right tabular-nums')}
                >
                  <table.FlexRender cell={cell} />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
