import { ChartColumnBig, Database, MessageSquareText, ShieldCheck, Users } from 'lucide-react';
import type { NavKey } from '@/lib/nav';

export const NAV_ICONS: Record<NavKey, typeof Database> = {
  ask: MessageSquareText,
  reports: ChartColumnBig,
  data: Database,
  members: Users,
  audit: ShieldCheck,
};
