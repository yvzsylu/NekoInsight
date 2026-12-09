'use client';

import { Download, Loader2, Printer, RefreshCw } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { AgentError } from '@/lib/report/api';
import { downloadCsv, rerunReport } from '@/lib/report/export';

/** Reruns the current version with fresh data; every reader may do this (run-report checks access). */
export function RerunButton({ reportId, disabled, onDone }: { reportId: string; disabled: boolean; onDone: () => void }) {
  const t = useTranslations('run');
  const te = useTranslations('errors');
  const [busy, setBusy] = useState(false);
  const rerun = async () => {
    setBusy(true);
    try {
      const { status } = await rerunReport(reportId);
      if (status === 'succeeded') toast.success(t('rerunDone'));
      onDone();
    } catch (error) {
      toast.error(te(error instanceof AgentError ? error.code : 'internal'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant="outline" size="sm" disabled={disabled || busy} onClick={() => void rerun()}>
      {busy ? <Loader2 className="size-4 animate-spin" aria-hidden /> : <RefreshCw className="size-4" aria-hidden />}
      {busy ? t('rerunning') : t('rerun')}
    </Button>
  );
}

export function PrintButton() {
  const t = useTranslations('run');
  return (
    <Button variant="outline" size="sm" onClick={() => window.print()}>
      <Printer className="size-4" aria-hidden />
      {t('print')}
    </Button>
  );
}

/** Downloads one block's rows as CSV (export-report audits it). */
export function CsvButton({ runId, blockId }: { runId: string; blockId: string }) {
  const t = useTranslations('run');
  const te = useTranslations('errors');
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try {
      await downloadCsv(runId, blockId);
      toast.success(t('csvDone'));
    } catch (error) {
      toast.error(te(error instanceof AgentError ? error.code : 'internal'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Button variant="ghost" size="icon" className="-mt-1 size-8 print:hidden" disabled={busy} aria-label={t('csv')} title={t('csv')}
      onClick={() => void download()}>
      {busy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />}
    </Button>
  );
}
