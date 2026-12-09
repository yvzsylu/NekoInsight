'use client';

import { Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { BrandMark } from '@/components/brand';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import type { NavKey } from '@/lib/nav';
import type { ProjectSummary } from '@/lib/session';
import { cn } from '@/lib/utils';
import { NAV_ICONS } from './nav-icons';
import { SIDEBAR_COOKIE } from './sidebar-cookie';
import { ProjectSwitcher } from './project-switcher';
import { type ShellUser, UserMenu } from './user-menu';

interface ShellProps {
  nav: NavKey[];
  projects: ProjectSummary[];
  current: ProjectSummary | null;
  user: ShellUser;
  /** From the sidebar cookie, so the first render already has the right width. */
  initialCollapsed: boolean;
  children: ReactNode;
}

export function AppShell({ nav, projects, current, user, initialCollapsed, children }: ShellProps) {
  const t = useTranslations('nav');
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const active = nav.find((key) => pathname === `/${key}` || pathname.startsWith(`/${key}/`));

  const toggle = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${SIDEBAR_COOKIE}=${next ? '1' : '0'}; path=/; max-age=31536000; samesite=lax`;
  };

  const sidebar = (mode: 'rail' | 'drawer') => {
    const compact = mode === 'rail' && collapsed;
    return (
      <div className="flex h-full flex-col gap-2 p-2.5">
        <ProjectSwitcher projects={projects} current={current} collapsed={compact} />
        <nav aria-label={t('primary')} className="mt-2 flex-1">
          <ul className="space-y-0.5">
            {nav.map((key) => {
              const Icon = NAV_ICONS[key];
              const isActive = key === active;
              const link = (
                <Link
                  href={`/${key}`}
                  onClick={() => setDrawerOpen(false)}
                  aria-current={isActive ? 'page' : undefined}
                  className={cn(
                    'flex h-9 items-center gap-2.5 rounded-[10px] px-2.5 text-sm transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40',
                    isActive
                      ? 'bg-accent font-medium text-foreground'
                      : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                    compact && 'justify-center px-0',
                  )}
                >
                  <Icon className={cn('size-4 shrink-0', isActive && 'text-primary')} aria-hidden />
                  {compact ? <span className="sr-only">{t(key)}</span> : t(key)}
                </Link>
              );
              return (
                <li key={key}>
                  {compact
                    ? (
                      <Tooltip>
                        <TooltipTrigger asChild>{link}</TooltipTrigger>
                        <TooltipContent side="right">{t(key)}</TooltipContent>
                      </Tooltip>
                    )
                    : link}
                </li>
              );
            })}
          </ul>
        </nav>
        <UserMenu user={user} compact={compact} />
      </div>
    );
  };

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex h-screen overflow-hidden print:block print:h-auto print:overflow-visible">
        <aside
          className={cn(
            'hidden shrink-0 border-r border-border bg-sidebar transition-[width] duration-200 ease-out motion-reduce:transition-none md:block print:hidden',
            collapsed ? 'w-16' : 'w-60',
          )}
        >
          {sidebar('rail')}
        </aside>
        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetContent side="left" className="w-72 p-0">
            <SheetTitle className="sr-only">{t('primary')}</SheetTitle>
            {sidebar('drawer')}
          </SheetContent>
        </Sheet>
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border px-3 md:px-5 print:hidden">
            <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setDrawerOpen(true)} aria-label={t('open')}>
              <Menu className="size-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="hidden md:inline-flex"
              onClick={toggle}
              aria-label={collapsed ? t('expand') : t('collapse')}
            >
              {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            </Button>
            <nav aria-label="Breadcrumb" className="min-w-0">
              <ol className="flex min-w-0 items-center gap-1.5 text-sm">
                <li className="hidden items-center gap-2 truncate text-muted-foreground sm:flex">
                  <BrandMark size={20} />
                  {current?.name ?? user.orgName}
                </li>
                {active && (
                  <>
                    <li aria-hidden className="hidden text-muted-foreground/60 sm:block">/</li>
                    <li aria-current="page" className="truncate font-medium">{t(active)}</li>
                  </>
                )}
              </ol>
            </nav>
          </header>
          <main className="min-h-0 flex-1 overflow-y-auto print:overflow-visible">{children}</main>
        </div>
      </div>
    </TooltipProvider>
  );
}
