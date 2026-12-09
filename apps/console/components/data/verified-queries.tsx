'use client';

import { Trash2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { toast } from 'sonner';
import { SqlCode } from '@/components/report/sql-code';
import { EmptyState } from '@/components/states';
import { Button } from '@/components/ui/button';
import type { VerifiedQuery } from '@/lib/data/load';
import { createClient } from '@/lib/supabase/client';

const dateFormat = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeZone: 'Europe/Istanbul' });

export function VerifiedQueries({ queries }: { queries: VerifiedQuery[] }) {
  const t = useTranslations('verified');
  const te = useTranslations('errors');
  const router = useRouter();
  if (queries.length === 0) return <EmptyState title={t('empty')} />;
  return (
    <ul className="space-y-4">
      {queries.map((q) => (
        <li key={q.id} className="space-y-2 rounded-card border border-border p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="font-medium">{q.question}</p>
              <p className="text-xs text-muted-foreground">{t('addedBy', { name: q.createdBy ?? '–', date: dateFormat.format(new Date(q.createdAt)) })}</p>
            </div>
            <Button variant="ghost" size="icon" className="size-8" aria-label={t('delete')}
              onClick={async () => {
                const { error } = await createClient().from('verified_queries').delete().eq('id', q.id);
                if (error) return toast.error(te('internal'));
                toast.success(t('deleted'));
                router.refresh();
              }}>
              <Trash2 className="size-4" />
            </Button>
          </div>
          <SqlCode sql={q.sql} />
        </li>
      ))}
    </ul>
  );
}
