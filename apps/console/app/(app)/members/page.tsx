import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { MembersWorkspace } from '@/components/members/members-workspace';
import { ForbiddenState, PageHeader } from '@/components/states';
import { areaAccess } from '@/lib/guard';
import { loadMembers } from '@/lib/members/load';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: 'Üyeler' };

export default async function MembersPage() {
  const t = await getTranslations();
  const { session, allowed } = await areaAccess('members');
  const header = <PageHeader title={t('pages.members.title')} description={t('pages.members.description')} />;
  if (!allowed) return <>{header}<div className="px-5 py-6 md:px-8"><ForbiddenState title={t('states.forbidden')} /></div></>;

  const data = await loadMembers(await createClient());
  const matrix = Object.fromEntries([...data.matrix].map(([user, roles]) => [user, Object.fromEntries(roles)]));
  return (
    <>
      {header}
      <div className="px-5 py-6 md:px-8">
        <MembersWorkspace
          members={data.members}
          projects={data.projects}
          matrix={matrix}
          currentUserId={session.userId}
          currentOrgRole={session.orgRole}
        />
      </div>
    </>
  );
}
