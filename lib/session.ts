import 'server-only';
import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SESSION_COOKIE, verifySession, sameOrigin, type Role } from './auth';
import { resolveSession, RANK } from './users';

export type CurrentUser = { username: string; name: string; role: Role; owner: boolean };

/** signed-in user for server components and route handlers (null if signed out or revoked) */
export async function currentUser(): Promise<CurrentUser | null> {
  const p = await verifySession((await cookies()).get(SESSION_COOKIE)?.value);
  return p ? resolveSession(p) : null;
}

export const can = (u: CurrentUser | null, min: Role) => !!u && RANK[u.role] >= RANK[min];

/**
 * For admin API routes: returns the user, or a ready-made error response.
 *   const g = await guard(req, 'publisher'); if (g instanceof Response) return g;
 */
export async function guard(req: Request, min: Role = 'editor'): Promise<CurrentUser | Response> {
  if (req.method !== 'GET' && !sameOrigin(req)) return NextResponse.json({ error: 'Bad origin' }, { status: 403 });
  const u = await currentUser();
  if (!u) return NextResponse.json({ error: 'Your session has ended. Sign in again.' }, { status: 401 });
  if (!can(u, min)) return NextResponse.json({ error: `This needs the ${min} role or higher.` }, { status: 403 });
  return u;
}
