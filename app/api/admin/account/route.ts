import { NextResponse } from 'next/server';
import { guard } from '@/lib/session';
import { checkOwnPassword, updateUser } from '@/lib/users';
import { logActivity } from '@/lib/cms/store';
import { SESSION_COOKIE } from '@/lib/auth';

/** change your own password (signs you out everywhere, including this browser) */
export async function POST(req: Request) {
  const g = await guard(req); if (g instanceof Response) return g;
  if (g.owner) return NextResponse.json({ error: 'The server owner password is set in the server environment (ADMIN_PASSWORD).' }, { status: 400 });
  const { current, next } = await req.json().catch(() => ({}));
  if (!checkOwnPassword(g.username, String(current || ''))) return NextResponse.json({ error: 'Your current password is not right.' }, { status: 400 });
  try { await updateUser(g.username, { password: String(next || '') }); } catch (e) { return NextResponse.json({ error: (e as Error).message }, { status: 400 }); }
  await logActivity(g.username, 'changed own password', 'account');
  const res = NextResponse.json({ ok: true });
  res.cookies.set(SESSION_COOKIE, '', { path: '/', maxAge: 0 });
  return res;
}
