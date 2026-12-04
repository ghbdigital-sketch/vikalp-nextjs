import { currentUser } from '@/lib/session';
import Account from './Account';

export default async function Page() {
  const u = (await currentUser())!;
  return <Account user={u} />;
}
