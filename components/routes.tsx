import { notFound } from 'next/navigation';
import { draftMode } from 'next/headers';
import SitePage, { PostPage } from './SitePage';
import { resolveRoute, pageMetadata, postMetadata } from '@/lib/content';
import type { Mode } from '@/lib/cms/model';
import type { Lang } from '@/lib/site';
import { currentUser } from '@/lib/session';

/**
 * Shared by the Hindi and English catch-all routes. Preview = draft mode cookie AND a valid
 * admin session (a revoked user cannot keep previewing). cookies() is only read in draft mode,
 * so normal visits stay static.
 */
async function mode(): Promise<Mode> {
  if (!(await draftMode()).isEnabled) return 'live';
  return (await currentUser()) ? 'preview' : 'live';
}

export async function routeMetadata(lang: Lang, slug?: string[]) {
  const r = resolveRoute(slug, await mode());
  if (!r) return {};
  return r.kind === 'page' ? pageMetadata(r.page, lang, await mode()) : postMetadata(r.post, lang);
}

export async function RoutePage({ lang, slug }: { lang: Lang; slug?: string[] }) {
  const m = await mode();
  const r = resolveRoute(slug, m);
  if (!r) notFound();
  return r.kind === 'page' ? <SitePage page={r.page} lang={lang} mode={m} /> : <PostPage post={r.post} lang={lang} mode={m} />;
}
