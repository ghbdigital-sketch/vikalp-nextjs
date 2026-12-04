import type { ReactNode } from 'react';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/session';
import AdminNav from './AdminNav';

export const dynamic = 'force-dynamic';

export default async function PanelLayout({ children }: { children: ReactNode }) {
  const u = await currentUser();
  if (!u) redirect('/admin/login');
  return (
    <>
      <AdminNav user={u} />
      {children}
    </>
  );
}
