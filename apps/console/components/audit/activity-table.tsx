import { getTranslations } from 'next-intl/server';
import { EmptyState } from '@/components/states';
import type { ActivityRow } from '@/lib/audit/load';

const COLUMNS = ['created', 'runs', 'refined', 'exported', 'received'] as const;

export async function ActivityTable({ rows, names }: { rows: ActivityRow[]; names: Record<string, string> }) {
  const t = await getTranslations('audit.activity');
  if (rows.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <div className="space-y-2">
      <p className="text-sm text-muted-foreground">{t('hint')}</p>
      <div className="overflow-x-auto rounded-card border border-border">
        <table className="w-full text-sm">
          <thead className="bg-muted/50 text-left text-muted-foreground">
            <tr>
              <th scope="col" className="px-4 py-2.5 font-medium">{t('user')}</th>
              {COLUMNS.map((c) => <th key={c} scope="col" className="px-4 py-2.5 text-right font-medium">{t(c)}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.userId} className="border-t border-border">
                <th scope="row" className="px-4 py-2.5 text-left font-medium">{names[r.userId] ?? r.userId.slice(0, 8)}</th>
                {COLUMNS.map((c) => <td key={c} className="px-4 py-2.5 text-right tabular-nums">{r[c].toLocaleString('tr-TR')}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
