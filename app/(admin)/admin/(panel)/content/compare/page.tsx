import { currentUser } from '@/lib/session';
import CompareEditor from './CompareEditor';

export default async function Page() {
  const u = (await currentUser())!;
  return <CompareEditor role={u.role} />;
}
