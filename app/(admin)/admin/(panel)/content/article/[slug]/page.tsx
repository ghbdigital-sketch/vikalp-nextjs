import { currentUser } from '@/lib/session';
import { PAGES } from '@/lib/content';
import ArticleEditor from './ArticleEditor';

/** /admin/content/article/new creates an article; any other slug edits it */
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const u = (await currentUser())!;
  const internal = PAGES.map((p) => ({ href: p.route, label: p.title.en.replace(/\s*\|\s*Vikalp$/, '') }));
  return <ArticleEditor slug={slug === 'new' ? null : slug} role={u.role} internal={internal} />;
}
