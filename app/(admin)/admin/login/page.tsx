'use client';
import { useState } from 'react';

export default function Login() {
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true); setErr('');
    const fd = new FormData(e.currentTarget);
    const r = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: fd.get('username'), password: fd.get('password') }) });
    if (r.ok) location.href = '/admin';
    else { setErr((await r.json().catch(() => ({}))).error || 'Sign-in failed'); setBusy(false); }
  }
  return (
    <div className="login">
      <img src="/assets/img/vikalp-logo.png" alt="Vikalp" />
      <h1>Admin</h1>
      <p className="sub">Content, analytics and settings</p>
      <form onSubmit={submit}>
        <label>Username<input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required autoFocus /></label>
        <label>Password<input type="password" name="password" autoComplete="current-password" required /></label>
        {err && <div className="err">{err}</div>}
        <button className="b dark" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
    </div>
  );
}
