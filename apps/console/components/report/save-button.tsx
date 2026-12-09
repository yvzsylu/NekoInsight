'use client';

import { Bookmark, BookmarkCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { createClient } from '@/lib/supabase/client';

/** Saving shares the report with the project's viewers (audited as report.save). */
export function SaveButton({ reportId, initialSaved }: { reportId: string; initialSaved: boolean }) {
  const t = useTranslations('save');
  const te = useTranslations('errors');
  const [saved, setSaved] = useState(initialSaved);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    setBusy(true);
    const next = !saved;
    const { error } = await createClient().from('reports').update({ is_saved: next }).eq('id', reportId);
    setBusy(false);
    if (error) {
      toast.error(te('internal'));
      return;
    }
    setSaved(next);
    toast.success(next ? t('savedToast') : t('unsavedToast'));
  };

  return (
    <Button variant={saved ? 'secondary' : 'outline'} size="sm" disabled={busy} onClick={() => void toggle()} aria-pressed={saved}
      title={saved ? t('unsave') : t('save')}>
      {saved ? <BookmarkCheck className="size-4 text-primary" aria-hidden /> : <Bookmark className="size-4" aria-hidden />}
      {saved ? t('saved') : t('save')}
    </Button>
  );
}
