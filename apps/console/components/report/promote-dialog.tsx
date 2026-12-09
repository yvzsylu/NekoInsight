'use client';

import { BadgeCheck } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { blockTitleOf } from '@/lib/report/blocks';
import { promotionRows } from '@/lib/report/promote';
import type { BlockResult, ReportSpec } from '@/lib/report/schema';
import { createClient } from '@/lib/supabase/client';

/** Project admins turn a well-rated report's queries into verified queries (audited by trigger). */
export function PromoteDialog(
  { spec, results, projectId, userId }: { spec: ReportSpec; results: Map<string, BlockResult>; projectId: string; userId: string },
) {
  const t = useTranslations('promote');
  const te = useTranslations('errors');
  const tr = useTranslations('refine');
  const candidates = spec.blocks.filter((b) => { const r = results.get(b.id); return r && !r.error && r.rows.length > 0; });
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>(candidates.map((b) => b.id));
  const [question, setQuestion] = useState(spec.question);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    const rows = promotionRows(spec, picked, question, { projectId, userId });
    const { error } = await createClient().from('verified_queries').insert(rows);
    setBusy(false);
    if (error) {
      toast.error(te(error.code === '42501' ? 'forbidden' : 'internal'));
      return;
    }
    toast.success(t('done', { count: rows.length }));
    setOpen(false);
  };

  if (candidates.length === 0) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm"><BadgeCheck className="size-4" aria-hidden />{t('open')}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('body')}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="promote-question">{t('question')}</Label>
            <Input id="promote-question" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={1800} />
          </div>
          <ul className="space-y-2">
            {candidates.map((b) => (
              <li key={b.id} className="flex items-center gap-2 text-sm">
                <Checkbox
                  id={`promote-${b.id}`}
                  checked={picked.includes(b.id)}
                  onCheckedChange={(checked) => setPicked((p) => (checked ? [...p, b.id] : p.filter((id) => id !== b.id)))}
                />
                <Label htmlFor={`promote-${b.id}`} className="font-normal">{blockTitleOf(b)}</Label>
              </li>
            ))}
          </ul>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => setOpen(false)}>{tr('cancel')}</Button>
          <Button onClick={() => void submit()} disabled={busy || picked.length === 0 || question.trim().length < 3}>{t('submit')}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
