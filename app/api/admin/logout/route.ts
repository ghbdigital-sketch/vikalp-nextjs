import { NextResponse } from 'next/server';
import { draftMode } from 'next/headers';
import { SESSION_COOKIE } from '@/lib/auth';

export async function POST(req: Request) {
  (await draftMode()).disable();
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || '').split(',')[0].trim();
  const proto = (req.headers.get('x-forwarded-proto') || '').split(',')[0].trim() || (req.url.startsWith('https://') ? 'https' : 'http');
  const dest = host ? new URL('/admin/login', `${proto}://${host}`) : new URL('/admin/login', req.url);
  const res = NextResponse.redirect(dest, 303);
  res.cookies.set(SESSION_COOKIE, '', { path: '/', maxAge: 0 });
  return res;
}
