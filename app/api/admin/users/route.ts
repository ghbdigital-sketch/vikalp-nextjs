import { NextResponse } from 'next/server';
import { guard } from '@/lib/session';
import { publicUsers, createUser, updateUser, deleteUser, isOwner } from '@/lib/users';
import { logActivity } from '@/lib/cms/store';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const g = await guard(req, 'admin'); if (g instanceof Response) return g;
  return NextResponse.json({ users: publicUsers(), me: g.username });
}

/** actions: create · update (name/role/disabled) · password (reset) · delete */
export async function POST(req: Request) {
  const g = await guard(req, 'admin'); if (g instanceof Response) return g;
  try {
    const b = await req.json();
    const target = String(b.username || '').toLowerCase();
    if (b.action !== 'create' && isOwner(target)) throw new Error('The server owner account is managed through the server environment, not here.');
    if (target === g.username && (b.action === 'delete' || b.disabled === true || (b.role && b.role !== 'admin')))
      throw new Error('You cannot remove, disable or demote your own account. Ask another admin.');
    switch (b.action) {
      case 'create': await createUser({ username: target, name: String(b.name || ''), role: b.role, password: String(b.password || '') }, g.username); break;
      case 'update': await updateUser(target, { name: b.name, role: b.role, disabled: b.disabled }); break;
      case 'password': await updateUser(target, { password: String(b.password || '') }); break;
      case 'delete': await deleteUser(target); break;
      default: throw new Error('Unknown action');
    }
    const what = b.action === 'update' ? `updated (${[b.role && 'role ' + b.role, b.disabled === true && 'disabled', b.disabled === false && 'enabled', b.name && 'name'].filter(Boolean).join(', ')})` : b.action === 'password' ? 'reset password' : b.action === 'create' ? `created (${b.role})` : 'deleted';
    await logActivity(g.username, 'user ' + what, target);
    return NextResponse.json({ users: publicUsers() });
  } catch (e) {
    return NextResponse.json({ error: String((e as Error).message) }, { status: 400 });
  }
}
