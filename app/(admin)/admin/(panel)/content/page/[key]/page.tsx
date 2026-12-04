import { notFound } from 'next/navigation';
import { currentUser } from '@/lib/session';
import { PAGES } from '@/lib/content';
import PageEditor from './PageEditor';

export default async function Page({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  if (!PAGES.some((p) => p.key === key)) notFound();
  const u = (await currentUser())!;
  return <PageEditor pageKey={key} role={u.role} />;
}
