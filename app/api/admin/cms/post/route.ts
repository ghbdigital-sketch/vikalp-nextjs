import { NextResponse } from 'next/server';
import { guard } from '@/lib/session';
import { readDoc, listPostIdsSync } from '@/lib/cms/store';
import { type Post } from '@/lib/cms/model';
import { runDocAction, validatePost, checkPublishablePost, removePost, validSlug, docState, fail, Invalid } from '@/lib/cms/actions';
import { mutate, logActivity } from '@/lib/cms/store';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const g = await guard(req); if (g instanceof Response) return g;
  const slug = new URL(req.url).searchParams.get('slug');
  if (!slug) {
    const list = await Promise.all(listPostIdsSync().map(async (s) => {
      const d = await readDoc<Post>('post:' + s);
      const cur = d.draft ?? d.published;
      return { slug: s, title: cur?.title, date: cur?.date, live: !!d.published, draft: !!d.draft, publishedAt: d.publishedAt, draftBy: d.draftBy };
    }));
    return NextResponse.json({ posts: list });
  }
  if (!listPostIdsSync().includes(slug)) return NextResponse.json({ error: 'Article not found' }, { status: 404 });
  return NextResponse.json({ slug, state: docState(await readDoc<Post>('post:' + slug)) });
}

export async function POST(req: Request) {
  const g = await guard(req); if (g instanceof Response) return g;
  try {
    const body = await req.json();
    const slug = String(body.slug || '');
    if (body.action === 'create') {
      if (!validSlug(slug)) throw new Invalid('Web address: 3–100 lowercase letters, numbers and single dashes (e.g. copper-t-ke-fayde). It must not repeat an existing article.');
      if (listPostIdsSync().includes(slug)) throw new Invalid('An article with that web address already exists.');
      const data = validatePost(body.data, slug);
      await mutate<Post>('post:' + slug, (d) => { d.draft = data; d.draftAt = new Date().toISOString(); d.draftBy = g.username; });
      await logActivity(g.username, 'created article (draft)', 'Article /blog/' + slug);
      return NextResponse.json({ slug });
    }
    if (!listPostIdsSync().includes(slug)) return NextResponse.json({ error: 'Article not found' }, { status: 404 });
    if (body.action === 'delete') { await removePost(slug, g); return NextResponse.json({ deleted: true }); }
    const d = await runDocAction<Post>('post:' + slug, g, body, (x) => validatePost(x, slug), () => null, { publishCheck: checkPublishablePost });
    return NextResponse.json({ state: docState(d) });
  } catch (e) { return fail(e); }
}
