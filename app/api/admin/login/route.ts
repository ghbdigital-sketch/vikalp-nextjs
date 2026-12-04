import { NextResponse } from 'next/server';
import { createSession, sameOrigin, SESSION_COOKIE, SESSION_HOURS } from '@/lib/auth';
import { verifyLogin, touchLogin } from '@/lib/users';
import { logActivity } from '@/lib/cms/store';

// in-memory throttle: 8 failed attempts per 10 minutes per IP (single PM2 process)
const tries = new Map<string, number[]>();

export async function POST(req: Request) {
  if (!sameOrigin(req)) return NextResponse.json({ error: 'Bad origin' }, { status: 403 });
  const ip = (req.headers.get('x-forwarded-for') || '').split(',')[0].trim() || req.headers.get('x-real-ip') || 'local';
  const now = Date.now();
  const list = (tries.get(ip) || []).filter((t) => now - t < 600e3);
  if (list.length >= 8) return NextResponse.json({ error: 'Too many attempts. Try again in 10 minutes.' }, { status: 429 });

  const { username, password } = await req.json().catch(() => ({}));
  const who = verifyLogin(String(username || ''), String(password || ''));
  if (!who) {
    tries.set(ip, [...list, now]);
    return NextResponse.json({ error: 'Wrong username or password' }, { status: 401 });
  }
  tries.delete(ip);
  await touchLogin(who.u);
  await logActivity(who.u, 'signed in', 'admin');
  const res = NextResponse.json({ ok: true });
  const proto = (req.headers.get('x-forwarded-proto') || '').split(',')[0].trim();
  const secure = proto ? proto === 'https' : req.url.startsWith('https://');
  res.cookies.set(SESSION_COOKIE, await createSession({ u: who.u, r: who.r, pv: who.pv }), {
    httpOnly: true, sameSite: 'strict', secure, path: '/', maxAge: SESSION_HOURS * 3600,
  });
  return res;
}
