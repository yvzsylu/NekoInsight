import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { AppShell } from '@/components/shell/app-shell';
import { SIDEBAR_COOKIE } from '@/components/shell/sidebar-cookie';
import { visibleNav } from '@/lib/nav';
import { getSession } from '@/lib/session';

export default async function AppLayout({ children }: { children: ReactNode }) {
  const session = await getSession();
  if (session.mfaRequired && session.aal !== 'aal2') redirect('/mfa');
  const nav = visibleNav({ orgRole: session.orgRole, projectRole: session.current?.role ?? null });
  const initialCollapsed = (await cookies()).get(SIDEBAR_COOKIE)?.value === '1';
  return (
    <AppShell
      initialCollapsed={initialCollapsed}
      nav={nav}
      projects={session.projects}
      current={session.current}
      user={{ name: session.fullName, email: session.email, orgRole: session.orgRole, orgName: session.orgName }}
    >
      {children}
    </AppShell>
  );
}
