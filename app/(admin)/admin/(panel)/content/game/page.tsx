import { currentUser } from '@/lib/session';
import GameEditor from './GameEditor';

export default async function Page() {
  const u = (await currentUser())!;
  return <GameEditor role={u.role} />;
}
