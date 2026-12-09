import { Check, CircleDashed, Loader2, X } from 'lucide-react';
import { cn } from '@/lib/utils';

export type StageStatus = 'pending' | 'running' | 'done' | 'failed';

/** A short live checklist for multi-step admin actions (upload, connect, profile). */
export function StageList({ stages }: { stages: Array<{ key: string; label: string; status: StageStatus; extra?: string }> }) {
  return (
    <ol className="space-y-2.5" aria-live="polite">
      {stages.map((s) => (
        <li key={s.key} className="flex items-center gap-2.5 text-sm">
          {s.status === 'done' && <Check className="size-4 text-success" aria-hidden />}
          {s.status === 'running' && <Loader2 className="size-4 animate-spin text-primary motion-reduce:animate-none" aria-hidden />}
          {s.status === 'failed' && <X className="size-4 text-destructive" aria-hidden />}
          {s.status === 'pending' && <CircleDashed className="size-4 text-muted-foreground/60" aria-hidden />}
          <span className={cn('flex-1', s.status === 'pending' && 'text-muted-foreground', s.status === 'running' && 'font-medium')}>
            {s.label}
          </span>
          {s.extra && <span className="text-xs text-muted-foreground tabular-nums">{s.extra}</span>}
        </li>
      ))}
    </ol>
  );
}
