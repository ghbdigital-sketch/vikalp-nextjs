'use client';
import { useEffect, useState } from 'react';

type B = { minGames: number; scores: Record<string, number>; source: string; period?: string; updatedAt?: string };
type P = { show: boolean; total: number; pct: Record<string, number> };
const SCORES = Array.from({ length: 13 }, (_, k) => String(Math.round((k / 12) * 100)));

function lastMonth() {
  const d = new Date();
  const s = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1));
  const e = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 0));
  return { start: s.toISOString().slice(0, 10), end: e.toISOString().slice(0, 10) };
}

export default function BenchmarkPage() {
  const [b, setB] = useState<B | null>(null);
  const [p, setP] = useState<P | null>(null);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  const [busy, setBusy] = useState(false);
  const [range, setRange] = useState(lastMonth);

  useEffect(() => {
    fetch('/api/admin/benchmark').then((r) => r.json()).then((d) => { setB(d.benchmark); setP(d.preview); });
  }, []);

  async function call(url: string, body: unknown, ok: string) {
    setBusy(true); setMsg({});
    const r = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    setBusy(false);
    if (!r.ok) { setMsg({ err: d.error || 'Something went wrong' }); return; }
    setB(d.benchmark); setP(d.preview); setMsg({ ok });
  }

  if (!b || !p) return (<><div className="pg">Loading…</div></>);
  const total = SCORES.reduce((a, s) => a + (Number(b.scores[s]) || 0), 0);

  return (
    <>
      
      <div className="pg">
        <h1>Game benchmark</h1>
        <p className="sub">
          Drives the line “better than X% of players” on the myth-game result screen. X is the share of completed games with a lower score.
          Each month, import the score spread from GA4 (or type it in). The game picks it up within 5 minutes; no redeploy.
        </p>

        <div className="two">
          <section className="card">
            <h2>1 · Import from GA4</h2>
            <p className="note" style={{ marginBottom: 10 }}>Counts completed games (<code>tool_complete</code>) by score for the dates you choose. Use all dates since launch for the most stable figure.</p>
            <div className="bar">
              <label>From<input type="date" value={range.start} onChange={(e) => setRange({ ...range, start: e.target.value })} /></label>
              <label>To<input type="date" value={range.end} onChange={(e) => setRange({ ...range, end: e.target.value })} /></label>
              <button className="b dark" disabled={busy} onClick={() => call('/api/admin/benchmark/import', range, 'Imported from GA4 and saved.')}>Import and save</button>
            </div>

            <h2 style={{ marginTop: 18 }}>2 · Or edit by hand</h2>
            <div className="grid13">
              {SCORES.map((s) => (
                <label key={s}>Score {s}
                  <input type="number" min={0} value={b.scores[s] ?? 0} onChange={(e) => setB({ ...b, scores: { ...b.scores, [s]: Number(e.target.value) } })} />
                </label>
              ))}
            </div>
            <div className="bar" style={{ marginTop: 14 }}>
              <label>Show the line after this many games
                <input type="number" min={1} value={b.minGames} onChange={(e) => setB({ ...b, minGames: Number(e.target.value) })} />
              </label>
              <button className="b" disabled={busy} onClick={() => call('/api/admin/benchmark', b, 'Saved.')}>Save</button>
            </div>
            {msg.ok && <div className="okm">{msg.ok}</div>}
            {msg.err && <div className="err">{msg.err}</div>}
          </section>

          <section className="card">
            <h2>What players see now</h2>
            <p>
              Completed games on file: <b>{p.total.toLocaleString('en-IN')}</b> · threshold <b>{b.minGames.toLocaleString('en-IN')}</b>
            </p>
            <div className={p.show ? 'okm' : 'flag'}>{p.show ? 'The line is live on the result screen.' : 'Hidden: not enough games yet.'}</div>
            <p className="note">Source: {b.source}{b.period ? ` (${b.period})` : ''}{b.updatedAt ? ` · saved ${new Date(b.updatedAt).toLocaleString('en-IN')}` : ''}</p>
            {total !== p.total && <p className="note">Unsaved edits: {total.toLocaleString('en-IN')} games in the form.</p>}
            <table style={{ marginTop: 10 }}>
              <thead><tr><th>Score</th><th style={{ textAlign: 'right' }}>Games</th><th style={{ textAlign: 'right' }}>Result screen says</th></tr></thead>
              <tbody>
                {SCORES.map((s) => (
                  <tr key={s}>
                    <td>{s}/100</td>
                    <td className="n">{(b.scores[s] ?? 0).toLocaleString('en-IN')}</td>
                    <td className="n">{p.show && p.pct[s] > 0 ? `better than ${p.pct[s]}%` : '(line hidden)'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      </div>
    </>
  );
}
