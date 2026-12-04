import { NextResponse } from 'next/server';
import { draftMode } from 'next/headers';
import { SESSION_COOKIE } from '@/lib/auth';

export async function POST(req: Request) {
  (await draftMode()).disable();
  const res = NextResponse.redirect(new URL('/admin/login', req.url), 303);
  res.cookies.set(SESSION_COOKIE, '', { path: '/', maxAge: 0 });
  return res;
}
