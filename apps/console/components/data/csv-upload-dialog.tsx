'use client';

import { Upload } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { isValidTableName, MAX_UPLOAD_BYTES, sourceNameFromFile, storagePath, toTableName } from '@/lib/data/names';
import { stageStatuses } from '@/lib/data/stages';
import { uploadWithProgress } from '@/lib/data/upload';
import { AgentError, callFunction } from '@/lib/report/api';
import { StageList } from './stage-list';

type Stage = 'upload' | 'ingest' | 'profile';
const ORDER: Stage[] = ['upload', 'ingest', 'profile'];

/** Upload → ingest-file → profile-source, with live progress. */
export function CsvUploadDialog({ projectId }: { projectId: string }) {
  const t = useTranslations('upload');
  const te = useTranslations('errors');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [sourceName, setSourceName] = useState('');
  const [tableName, setTableName] = useState('');
  const [replace, setReplace] = useState(false);
  const [stage, setStage] = useState<Stage | 'done' | 'idle'>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string | null>(null);
  const running = stage !== 'idle' && stage !== 'done' && !error;

  const pick = (picked: File | null) => {
    setError(null);
    setFile(picked);
    if (!picked) return;
    if (!picked.name.toLowerCase().endsWith('.csv')) setError(t('notCsv'));
    else if (picked.size > MAX_UPLOAD_BYTES) setError(t('tooLarge'));
    setSourceName(sourceNameFromFile(picked.name));
    setTableName(toTableName(picked.name));
  };

  const reset = () => {
    setFile(null);
    setStage('idle');
    setProgress(0);
    setError(null);
    setSummary(null);
  };

  const start = async (event: FormEvent) => {
    event.preventDefault();
    if (!file || error || !isValidTableName(tableName)) return;
    try {
      setStage('upload');
      const path = storagePath(projectId, tableName);
      await uploadWithProgress(path, file, setProgress);
      setStage('ingest');
      const ingested = await callFunction<{ dataSourceId: string; rowCount: number; columns: unknown[] }>('ingest-file', {
        projectId, path, dataSourceName: sourceName.trim(), tableName, replace,
      });
      setSummary(t('rows', { count: ingested.rowCount.toLocaleString('tr-TR'), columns: ingested.columns.length }));
      router.refresh();
      setStage('profile');
      await callFunction('profile-source', { dataSourceId: ingested.dataSourceId });
      setStage('done');
      router.refresh();
    } catch (e) {
      setError(te(e instanceof AgentError ? e.code : 'internal'));
      router.refresh();
    }
  };

  const statuses = stageStatuses(ORDER, stage, error !== null && stage !== 'idle');
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!running) { setOpen(next); if (!next) reset(); } }}>
      <DialogTrigger asChild>
        <Button><Upload className="size-4" aria-hidden />{t('title')}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('body')}</DialogDescription>
        </DialogHeader>
        {stage === 'idle'
          ? (
            <form id="csv-upload" onSubmit={start} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="csv-file">{t('file')}</Label>
                <Input id="csv-file" type="file" accept=".csv,text/csv" onChange={(e) => pick(e.target.files?.[0] ?? null)} />
                <p className="text-xs text-muted-foreground">{t('fileHint')}</p>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2">
                  <Label htmlFor="csv-source">{t('sourceName')}</Label>
                  <Input id="csv-source" value={sourceName} onChange={(e) => setSourceName(e.target.value)} maxLength={200} required />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="csv-table">{t('tableName')}</Label>
                  <Input id="csv-table" value={tableName} onChange={(e) => setTableName(e.target.value)} maxLength={63} required
                    aria-invalid={tableName !== '' && !isValidTableName(tableName)} className="font-mono" />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">{t('tableNameHint')}</p>
              <div className="flex items-center gap-2">
                <Checkbox id="csv-replace" checked={replace} onCheckedChange={(c) => setReplace(c === true)} />
                <Label htmlFor="csv-replace" className="font-normal">{t('replace')}</Label>
              </div>
            </form>
          )
          : (
            <StageList
              stages={[
                ...ORDER.map((key) => ({
                  key,
                  label: t(`stages.${key}`),
                  status: statuses[key],
                  extra: key === 'upload' ? `%${Math.round(progress * 100)}` : key === 'ingest' ? summary ?? undefined : undefined,
                })),
                ...(stage === 'done' ? [{ key: 'done', label: t('stages.done'), status: 'done' as const }] : []),
              ]}
            />
          )}
        {error && <Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert>}
        <DialogFooter>
          {stage === 'idle'
            ? <Button type="submit" form="csv-upload" disabled={!file || error !== null || !isValidTableName(tableName) || !sourceName.trim()}>{t('start')}</Button>
            : <Button variant="outline" disabled={running} onClick={() => { setOpen(false); reset(); }}>{t('close')}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
