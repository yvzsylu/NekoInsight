import { redirect } from 'next/navigation';
import { homePath } from '@/lib/nav';
import { getSession } from '@/lib/session';

/** Sends the user to their first area (outside the app layout so the redirect is a real 307). */
export default async function Home() {
  const session = await getSession();
  if (session.mfaRequired && session.aal !== 'aal2') redirect('/mfa');
  redirect(homePath({ orgRole: session.orgRole, projectRole: session.current?.role ?? null }));
}
