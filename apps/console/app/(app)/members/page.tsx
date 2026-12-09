import type { Metadata } from 'next';
import { AreaPage } from '@/components/area-page';

export const metadata: Metadata = { title: 'Üyeler' };

export default function Page() {
  return <AreaPage area="members" />;
}
