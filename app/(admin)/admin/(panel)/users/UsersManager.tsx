'use client';
import { useEffect, useState } from 'react';
import { api, Msg, fmt, type Role } from '../ui';

type U = { username: string; name: string; role: Role; disabled?: boolean; createdAt: string; createdBy?: string; lastLogin?: string; owner?: boolean };
const ROLE_HELP: Record<Role, string> = {
  editor: 'Edits content and saves drafts. Cannot publish.',
  publisher: 'Everything an editor does, plus publish, revert, delete articles and the game benchmark.',
  admin: 'Everything, plus managing users.',
};

export default function UsersManager({ me }: { me: string }) {
  const [users, setUsers] = useState<U[]>([]);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  const [form, setForm] = useState({ username: '', name: '', role: 'editor' as Role, password: '' });
  const load = () => api<{ users: U[] }>('/api/admin/users').then((d) => setUsers(d.users)).catch((e) => setMsg({ err: e.message }));
  useEffect(() => { load(); }, []);

  async function act(body: any, ok: string) {
    setMsg({});
    try { const d = await api<{ users: U[] }>('/api/admin/users', body); setUsers(d.users); setMsg({ ok }); return true; }
    catch (e) { setMsg({ err: (e as Error).message }); return false; }
  }

  return (
    <div className="pg">
      <h1>Users</h1>
      <p className="sub">Give each person their own login. Suggested set-up: D&apos;Curators team as <b>editors</b> or <b>publishers</b>, IDF reviewers as <b>publishers</b>, one or two <b>admins</b>.</p>
      <Msg m={msg} />
      <section className="card">
        <table className="list">
          <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Last sign-in</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.username} className={u.disabled ? 'dimrow' : ''}>
                <td>{u.name}{u.username === me && <em className="me"> (you)</em>}</td>
                <td><code>{u.username}</code></td>
                <td>{u.owner ? 'admin (server)' : (
                  <select value={u.role} disabled={u.username === me} aria-label={'Role for ' + u.username}
                    onChange={(e) => act({ action: 'update', username: u.username, role: e.target.value }, `Role changed for ${u.username}.`)}>
                    <option value="editor">editor</option><option value="publisher">publisher</option><option value="admin">admin</option>
                  </select>)}</td>
                <td>{u.owner ? '–' : fmt(u.lastLogin) || 'never'}</td>
                <td>{u.owner ? 'from server settings' : u.disabled ? 'disabled' : 'active'}</td>
                <td className="n">{!u.owner && u.username !== me && <>
                  <button className="b ghost sm" onClick={() => {
                    const p = prompt(`New password for ${u.username} (10+ characters, letters and numbers). They will be signed out everywhere.`);
                    if (p) act({ action: 'password', username: u.username, password: p }, `Password reset for ${u.username}. Share it with them securely.`);
                  }}>Reset password</button>{' '}
                  <button className="b ghost sm" onClick={() => act({ action: 'update', username: u.username, disabled: !u.disabled }, u.disabled ? 'User enabled.' : 'User disabled and signed out.')}>{u.disabled ? 'Enable' : 'Disable'}</button>{' '}
                  <button className="b ghost sm danger" onClick={() => confirm(`Delete ${u.username}? Their past activity stays in the log.`) && act({ action: 'delete', username: u.username }, 'User deleted.')}>Delete</button>
                </>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="card" style={{ marginTop: 20 }}>
        <h2>Add a user</h2>
        <form className="grid-form" onSubmit={async (e) => { e.preventDefault(); if (await act({ action: 'create', ...form }, `User ${form.username} created. Share the username and password with them securely.`)) setForm({ username: '', name: '', role: 'editor', password: '' }); }}>
          <label>Full name<input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
          <label>Username<input required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase() })} placeholder="e.g. priya.idf" autoComplete="off" /></label>
          <label>Role
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
              <option value="editor">editor</option><option value="publisher">publisher</option><option value="admin">admin</option>
            </select>
            <small className="note">{ROLE_HELP[form.role]}</small>
          </label>
          <label>Temporary password<input required type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} autoComplete="new-password" placeholder="10+ characters, letters and numbers" /></label>
          <button className="b dark">Add user</button>
        </form>
        <p className="note">Ask new users to change their password under their name (top right) after the first sign-in.</p>
      </section>
    </div>
  );
}
