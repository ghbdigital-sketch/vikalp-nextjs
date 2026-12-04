import { readActivity } from '@/lib/cms/store';

export const dynamic = 'force-dynamic';
const fmt = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export default async function Activity() {
  const rows = await readActivity(500);
  return (
    <div className="pg">
      <h1>Activity</h1>
      <p className="sub">Who changed what, newest first (last 500 entries). The full log is kept on the server in <code>DATA_DIR/cms/activity.log</code>.</p>
      <section className="card">
        <table className="list">
          <thead><tr><th>When</th><th>Who</th><th>What</th><th>Where</th><th>Note</th></tr></thead>
          <tbody>
            {rows.length ? rows.map((r: any, i: number) => (
              <tr key={i}><td style={{ whiteSpace: 'nowrap' }}>{fmt(r.at)}</td><td><code>{r.user}</code></td><td>{r.action}</td><td>{r.target}</td><td>{r.detail || ''}</td></tr>
            )) : <tr><td colSpan={5} className="note">No activity yet.</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  );
}
