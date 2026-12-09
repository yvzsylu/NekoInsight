import { FileText } from 'lucide-react';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

export interface RecentReport {
  id: string;
  title: string;
  updatedAt: string;
}

export async function RecentReports({ reports }: { reports: RecentReport[] }) {
  const t = await getTranslations('ask');
  const date = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Europe/Istanbul' });
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-medium text-muted-foreground">{t('recentTitle')}</h2>
      {reports.length === 0
        ? <p className="text-sm text-muted-foreground">{t('recentEmpty')}</p>
        : (
          <ul className="divide-y divide-border rounded-card border border-border">
            {reports.map((r) => (
              <li key={r.id}>
                <Link href={`/reports/${r.id}`} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-muted/40">
                  <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{r.title}</span>
                  <time dateTime={r.updatedAt} className="shrink-0 text-xs text-muted-foreground">{date.format(new Date(r.updatedAt))}</time>
                </Link>
              </li>
            ))}
          </ul>
        )}
    </section>
  );
}
