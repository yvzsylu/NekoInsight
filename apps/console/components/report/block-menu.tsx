'use client';

import { MoreHorizontal, Pencil } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Textarea } from '@/components/ui/textarea';
import { blockTitleOf } from '@/lib/report/blocks';
import { presetsFor } from '@/lib/report/presets';
import type { ReportBlock } from '@/lib/report/schema';

/** Per-block refine menu: presets plus a free instruction in a dialog. */
export function BlockMenu({ block, busy, onRefine }: { block: ReportBlock; busy: boolean; onRefine: (instruction: string) => void }) {
  const t = useTranslations('refine');
  const [open, setOpen] = useState(false);
  const [instruction, setInstruction] = useState('');
  const title = blockTitleOf(block);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (instruction.trim().length < 2) return;
    onRefine(instruction.trim());
    setOpen(false);
    setInstruction('');
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="-mt-1 -mr-2 size-8" disabled={busy} aria-label={t('blockMenu', { title })}>
            <MoreHorizontal className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {presetsFor(block).map((preset) => (
            <DropdownMenuItem key={preset} onSelect={() => onRefine(t(`presetInstructions.${preset}`))}>
              {t(`presets.${preset}`)}
            </DropdownMenuItem>
          ))}
          {presetsFor(block).length > 0 && <DropdownMenuSeparator />}
          <DropdownMenuItem onSelect={() => setOpen(true)}>
            <Pencil className="size-4" aria-hidden />
            {t('blockCustom')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={submit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>{t('blockDialogTitle', { title })}</DialogTitle>
              <DialogDescription>{t('blockDialogBody')}</DialogDescription>
            </DialogHeader>
            <Textarea
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder={t('blockPlaceholder')}
              maxLength={2000}
              rows={3}
              autoFocus
            />
            <DialogFooter>
              <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{t('cancel')}</Button>
              <Button type="submit" disabled={instruction.trim().length < 2}>{t('apply')}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
