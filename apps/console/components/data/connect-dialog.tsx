'use client';

import { Database } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { stageStatuses } from '@/lib/data/stages';
import { AgentError, callFunction } from '@/lib/report/api';
import { StageList } from './stage-list';

type Stage = 'connect' | 'profile';
const ORDER: Stage[] = ['connect', 'profile'];

/** connect-source (URL goes to Vault, never back to the browser) → profile-source. */
export function ConnectDialog({ projectId }: { projectId: string }) {
  const t = useTranslations('connect');
  const tu = useTranslations('upload');
  const te = useTranslations('errors');
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [connectionUrl, setConnectionUrl] = useState('');
  const [schema, setSchema] = useState('public');
  const [stage, setStage] = useState<Stage | 'done' | 'idle'>('idle');
  const [found, setFound] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const running = stage !== 'idle' && stage !== 'done' && !error;

  const reset = () => {
    setStage('idle');
    setError(null);
    setFound(null);
    setConnectionUrl('');
  };

  const start = async (event: FormEvent) => {
    event.preventDefault();
    try {
      setStage('connect');
      const connected = await callFunction<{ dataSourceId: string; tables: unknown[] }>('connect-source', {
        projectId, name: name.trim(), connectionUrl: connectionUrl.trim(), schema: schema.trim(),
      });
      setConnectionUrl('');
      setFound(t('tables', { count: connected.tables.length }));
      router.refresh();
      setStage('profile');
      await callFunction('profile-source', { dataSourceId: connected.dataSourceId });
      setStage('done');
      router.refresh();
    } catch (e) {
      setError(te(e instanceof AgentError ? e.code : 'internal'));
    }
  };

  const statuses = stageStatuses(ORDER, stage, error !== null && stage !== 'idle');
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!running) { setOpen(next); if (!next) reset(); } }}>
      <DialogTrigger asChild>
        <Button variant="outline"><Database className="size-4" aria-hidden />{t('title')}</Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('body')}</DialogDescription>
        </DialogHeader>
        {stage === 'idle'
          ? (
            <form id="pg-connect" onSubmit={start} className="space-y-4" autoComplete="off">
              <div className="space-y-2">
                <Label htmlFor="pg-name">{t('name')}</Label>
                <Input id="pg-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pg-url">{t('url')}</Label>
                <Input id="pg-url" type="password" value={connectionUrl} onChange={(e) => setConnectionUrl(e.target.value)}
                  placeholder={t('urlPlaceholder')} pattern="postgres(ql)?://.+" required className="font-mono" />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pg-schema">{t('schema')}</Label>
                <Input id="pg-schema" value={schema} onChange={(e) => setSchema(e.target.value)} pattern="[a-z_][a-z0-9_]{0,62}" required className="font-mono" />
              </div>
            </form>
          )
          : (
            <StageList
              stages={[
                ...ORDER.map((key) => ({ key, label: t(`stages.${key}`), status: statuses[key], extra: key === 'connect' ? found ?? undefined : undefined })),
                ...(stage === 'done' ? [{ key: 'done', label: t('stages.done'), status: 'done' as const }] : []),
              ]}
            />
          )}
        {error && <Alert variant="destructive" role="alert"><AlertDescription>{error}</AlertDescription></Alert>}
        <DialogFooter>
          {stage === 'idle'
            ? <Button type="submit" form="pg-connect">{t('start')}</Button>
            : <Button variant="outline" disabled={running} onClick={() => { setOpen(false); reset(); }}>{tu('close')}</Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
