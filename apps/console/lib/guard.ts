import 'server-only';

import { canOpen, type NavKey } from './nav';
import { getSession, type SessionContext } from './session';

/** The session and whether the user may open an area of the console. */
export async function areaAccess(key: NavKey): Promise<{ session: SessionContext; allowed: boolean }> {
  const session = await getSession();
  return { session, allowed: canOpen(key, { orgRole: session.orgRole, projectRole: session.current?.role ?? null }) };
}
