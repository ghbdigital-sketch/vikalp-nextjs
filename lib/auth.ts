/**
 * Admin session: a signed, expiring cookie (HMAC-SHA256 via Web Crypto, so the same
 * code runs in middleware and in route handlers). Payload: username, role, password version.
 * Route handlers re-check the user on every request (lib/session.ts), so disabling a user
 * or changing a password takes effect immediately.
 */
export const SESSION_COOKIE = 'vk_admin';
export const SESSION_HOURS = 12;

export type Role = 'editor' | 'publisher' | 'admin';
export type SessionPayload = { u: string; r: Role; pv: string; exp: number };

const enc = new TextEncoder();
const b64url = (buf: ArrayBuffer | Uint8Array) =>
  btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0)));

function secret() {
  const s = process.env.ADMIN_SESSION_SECRET || '';
  if (s.length < 32) throw new Error('ADMIN_SESSION_SECRET must be set (32+ characters)');
  return s;
}

async function hmac(data: string) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret()), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(data)));
}

/** constant-time string comparison */
export function safeEqual(a: string, b: string) {
  const x = enc.encode(a), y = enc.encode(b);
  let d = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

export async function createSession(p: Omit<SessionPayload, 'exp'>) {
  const payload = b64url(enc.encode(JSON.stringify({ ...p, exp: Date.now() + SESSION_HOURS * 3600e3 })));
  return payload + '.' + (await hmac(payload));
}

export async function verifySession(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  try {
    if (!safeEqual(sig, await hmac(payload))) return null;
    const p = JSON.parse(fromB64url(payload)) as SessionPayload;
    return typeof p.exp === 'number' && p.exp > Date.now() && p.u ? p : null;
  } catch {
    return null;
  }
}

/** Blocks cross-site form posts to admin APIs */
export function sameOrigin(req: Request) {
  const origin = req.headers.get('origin');
  if (!origin) return true; // same-origin fetches from older browsers
  try {
    return new URL(origin).host === (req.headers.get('x-forwarded-host') || req.headers.get('host'));
  } catch {
    return false;
  }
}
