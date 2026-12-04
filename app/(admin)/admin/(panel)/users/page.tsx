import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/session';
import UsersManager from './UsersManager';

export default async function Page() {
  const u = (await currentUser())!;
  if (u.role !== 'admin') redirect('/admin');
  return <UsersManager me={u.username} />;
}
