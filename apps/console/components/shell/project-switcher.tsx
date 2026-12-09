'use client';

import { Check, ChevronsUpDown } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useTransition } from 'react';
import { selectProject } from '@/app/actions';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import type { ProjectSummary } from '@/lib/session';
import { cn } from '@/lib/utils';

export function ProjectSwitcher(
  { projects, current, collapsed }: { projects: ProjectSummary[]; current: ProjectSummary | null; collapsed: boolean },
) {
  const t = useTranslations('project');
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const initial = current?.name.slice(0, 1).toLocaleUpperCase('tr') ?? '–';

  const choose = (id: string) =>
    startTransition(async () => {
      await selectProject(id);
      router.refresh();
    });

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className={cn(
          'flex w-full items-center gap-2.5 rounded-[10px] p-1.5 text-left outline-none transition-colors hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/40',
          pending && 'opacity-60',
        )}
        aria-label={t('switch')}
        disabled={projects.length === 0}
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-[8px] bg-primary text-sm font-semibold text-primary-foreground">
          {initial}
        </span>
        {!collapsed && (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium">{current?.name ?? t('none')}</span>
              {current && <span className="block truncate text-xs text-muted-foreground">{t(`roles.${current.role}`)}</span>}
            </span>
            <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel className="text-xs text-muted-foreground">{t('label')}</DropdownMenuLabel>
        {projects.map((project) => (
          <DropdownMenuItem key={project.id} onSelect={() => choose(project.id)} className="gap-2">
            <span className="min-w-0 flex-1">
              <span className="block truncate">{project.name}</span>
              <span className="block text-xs text-muted-foreground">{t(`roles.${project.role}`)}</span>
            </span>
            {project.id === current?.id && <Check className="size-4" aria-hidden />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
