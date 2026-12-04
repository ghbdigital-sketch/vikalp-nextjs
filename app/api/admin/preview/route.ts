import { draftMode } from 'next/headers';
import { redirect } from 'next/navigation';
import { guard } from '@/lib/session';

/** Turns on preview (Next.js draft mode) for this browser, then opens the page with unpublished changes */
export async function GET(req: Request) {
  const g = await guard(req); if (g instanceof Response) return g;
  const path = new URL(req.url).searchParams.get('path') || '/';
  if (!/^\/(?!\/)[\w\-/]*$/.test(path)) return new Response('Bad path', { status: 400 });
  (await draftMode()).enable();
  redirect(path);
}
