'use client';
import { useState } from 'react';
import { api, Msg } from '../ui';

const CAN = {
  editor: ['Edit page text, SEO titles, links and FAQs', 'Write and edit articles', 'Edit the myth game and comparison tool', 'Save drafts and preview them', 'View analytics and the activity log'],
  publisher: ['Everything an editor can do', 'Publish drafts so visitors see them', 'Load earlier versions back (revert)', 'Unpublish or delete articles', 'Update the game benchmark'],
  admin: ['Everything a publisher can do', 'Add, disable and remove users; reset passwords; change roles'],
};

export default function Account({ user }: { user: { username: string; name: string; role: 'editor' | 'publisher' | 'admin'; owner: boolean } }) {
  const [f, setF] = useState({ current: '', next: '', again: '' });
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  async function save(e: React.FormEvent) {
    e.preventDefault(); setMsg({});
    if (f.next !== f.again) { setMsg({ err: 'The two new passwords do not match.' }); return; }
    try { await api('/api/admin/account', { current: f.current, next: f.next }); setMsg({ ok: 'Password changed. Sign in again with the new password.' }); setTimeout(() => (location.href = '/admin/login'), 1500); }
    catch (e2) { setMsg({ err: (e2 as Error).message }); }
  }
  return (
    <div className="pg narrow">
      <h1>{user.name}</h1>
      <p className="sub"><code>{user.username}</code> · role <b>{user.role}</b></p>
      <div className="two">
        <section className="card">
          <h2>What you can do</h2>
          <ul className="ticks">{CAN[user.role].map((c) => <li key={c}>{c}</li>)}</ul>
        </section>
        <section className="card">
          <h2>Change password</h2>
          {user.owner ? <p className="note">This is the server owner account. Its password is set on the server (ADMIN_PASSWORD) by the developer.</p> : (
            <form className="grid-form one" onSubmit={save}>
              <label>Current password<input type="password" required autoComplete="current-password" value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></label>
              <label>New password<input type="password" required autoComplete="new-password" value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /><small className="note">10+ characters, letters and numbers.</small></label>
              <label>New password again<input type="password" required autoComplete="new-password" value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} /></label>
              <button className="b dark">Change password</button>
            </form>
          )}
          <Msg m={msg} />
        </section>
      </div>
    </div>
  );
}
