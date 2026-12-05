import { ga4Configured, ga4Status, missingCustomDimensions, toolFunnels, mythTrend, pageEngagement, ga4Error, type Step } from '@/lib/ga4';

export const dynamic = 'force-dynamic';

const pct = (x: number | null | undefined) => (x == null ? '–' : (x * 100).toFixed(x < 0.1 ? 1 : 0) + '%');
const num = (n: number) => n.toLocaleString('en-IN');

const ACTION_LABEL: Record<string, string> = {
  pdf_download: 'Downloaded PDF', new_selection: 'Started a new selection', method_page: 'Opened a method page', helpline_tap: 'Tapped the helpline',
  myths_page: 'Opened myths and facts', safe_days_page: 'Opened safe days', compare_tool: 'Opened the comparison tool', play_again: 'Played again',
};

function months(n = 12) {
  const out: string[] = [];
  const d = new Date();
  for (let k = 0; k < n; k++) {
    const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - k, 1));
    out.push(m.toISOString().slice(0, 7));
  }
  return out;
}
function range(month: string) {
  const [y, m] = month.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, 1)).toISOString().slice(0, 10);
  const last = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
  const today = new Date().toISOString().slice(0, 10);
  return { start, end: last > today ? today : last };
}
const monthLabel = (m: string) => new Date(m + '-01T00:00:00Z').toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** horizontal bars: one series, value printed beside each bar, native tooltip */
function Bars({ rows, alt, label = (k: string) => k }: { rows: [string, number][]; alt?: boolean; label?: (k: string) => string }) {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  if (!rows.length) return <p className="note">No events yet.</p>;
  return (
    <table>
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k}>
            <td style={{ width: '42%' }}>{label(k)}</td>
            <td><div className={'hb' + (alt ? ' alt' : '')} title={`${label(k)}: ${num(v)}`}><i style={{ width: (v / max) * 100 + '%' }} /></div></td>
            <td className="n">{num(v)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Funnel({ steps }: { steps: Step[] }) {
  const top = Math.max(1, steps[0]?.value || 0, ...steps.map((s) => s.value));
  return (
    <table>
      <thead><tr><th>Step</th><th></th><th style={{ textAlign: 'right' }}>Events</th><th style={{ textAlign: 'right' }}>vs previous</th></tr></thead>
      <tbody>
        {steps.map((s, k) => (
          <tr key={s.label}>
            <td>{s.label}</td>
            <td><div className="hb" title={`${s.label}: ${num(s.value)}`}><i style={{ width: (s.value / top) * 100 + '%' }} /></div></td>
            <td className="n">{num(s.value)}</td>
            <td className="n">{k ? pct(steps[k - 1].value ? s.value / steps[k - 1].value : null) : ''}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Kpis({ r }: { r: { impressions: number; startRate: number | null; completionRate: number | null; completes: number } }) {
  return (
    <div className="kpis">
      <div className="kpi"><small>Impressions</small><b>{num(r.impressions)}</b></div>
      <div className="kpi"><small>Start rate</small><b>{pct(r.startRate)}</b></div>
      <div className="kpi"><small>Completion rate</small><b>{pct(r.completionRate)}</b></div>
      <div className="kpi"><small>Completed</small><b>{num(r.completes)}</b></div>
    </div>
  );
}

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const ms = months();
  const sp = await searchParams;
  const month = sp.month && ms.includes(sp.month) ? sp.month : ms[0];
  const { start, end } = range(month);

  if (!ga4Configured()) {
    const envGtm = process.env.NEXT_PUBLIC_GTM_ID;
    const envGa4 = process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID;
    const st = ga4Status();
    return (
      <div className="pg">
        <h1>Tool funnels &amp; Analytics</h1>
        <p className="sub">Site tracking tag status and Google Analytics links.</p>

        <section className="card">
          <div className="row-h">
            <h2>Active tracking tag</h2>
            <span className="pill live">Live in &lt;head&gt;</span>
          </div>
          <table className="list">
            <tbody>
              <tr>
                <td><b>Google Tag Manager</b></td>
                <td><code>GTM-PWBP66V3</code></td>
                <td><span className="pill live">Installed on all pages</span></td>
              </tr>
              {envGtm && envGtm !== 'GTM-PWBP66V3' && (
                <tr>
                  <td><b>NEXT_PUBLIC_GTM_ID</b></td>
                  <td><code>{envGtm}</code></td>
                  <td><span className="pill">Env override</span></td>
                </tr>
              )}
              {envGa4 && (
                <tr>
                  <td><b>NEXT_PUBLIC_GA4_MEASUREMENT_ID</b></td>
                  <td><code>{envGa4}</code></td>
                  <td><span className="pill">Fallback</span></td>
                </tr>
              )}
            </tbody>
          </table>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 14 }}>
            <a className="b dark" href="https://analytics.google.com/" target="_blank" rel="noopener noreferrer">Open Google Analytics ↗</a>
            <a className="b ghost" href="https://tagmanager.google.com/" target="_blank" rel="noopener noreferrer">Open Google Tag Manager ↗</a>
          </div>
          <p className="note">Page views, tool funnels (<code>tool_view</code>, <code>tool_start</code>, <code>method_select</code>, <code>card_answer</code>, <code>tool_complete</code>, <code>result_action</code>), and 30s/60s engagement events are pushed to <code>window.dataLayer</code> for <code>GTM-PWBP66V3</code>. View live reports directly in Google Analytics.</p>
        </section>

        <section className="card" style={{ marginTop: 20 }}>
          <h2>In-dashboard GA4 Data API reports (optional)</h2>
          <div className="flag">GA4 is not connected yet</div>
          <table className="list" style={{ marginTop: 10, marginBottom: 12 }}>
            <tbody>
              <tr>
                <td><code>GA4_PROPERTY_ID</code></td>
                <td><span className={st.hasPropertyId ? 'pill live' : 'pill dirty'}>{st.hasPropertyId ? 'Set' : 'Missing'}</span></td>
              </tr>
              <tr>
                <td><code>GA4_SERVICE_ACCOUNT_JSON</code></td>
                <td><span className={st.hasServiceAccountJson ? 'pill live' : 'pill dirty'}>{st.hasServiceAccountJson ? 'Set' : 'Missing'}</span></td>
              </tr>
              {st.hasServiceAccountJson && (
                <tr>
                  <td><b>Service account JSON parse</b></td>
                  <td><span className={st.jsonValid ? 'pill live' : 'pill dirty'}>{st.jsonValid ? 'Valid' : 'Invalid'}</span></td>
                </tr>
              )}
            </tbody>
          </table>
          <p>To display the funnel tables directly inside this page as well, set <code>GA4_PROPERTY_ID</code> and <code>GA4_SERVICE_ACCOUNT_JSON</code> in the hosting environment, then reload. Steps are in <code>analytics/README.md</code>.</p>
          <p className="note">The game benchmark settings work without GA4 (enter numbers by hand).</p>
        </section>
      </div>
    );
  }

  let data: Awaited<ReturnType<typeof toolFunnels>> | null = null;
  let trend: Awaited<ReturnType<typeof mythTrend>> | null = null;
  let engaged: Awaited<ReturnType<typeof pageEngagement>> = [];
  const errors: string[] = [];
  const [fRes, tRes, eRes] = await Promise.allSettled([toolFunnels(start, end), mythTrend(6), pageEngagement(start, end)]);
  if (fRes.status === 'fulfilled') data = fRes.value;
  else errors.push('Tool funnels: ' + ga4Error(fRes.reason));
  if (tRes.status === 'fulfilled') trend = tRes.value;
  else errors.push('Myth trend: ' + ga4Error(tRes.reason));
  if (eRes.status === 'fulfilled') engaged = eRes.value;
  else errors.push('Page engagement: ' + ga4Error(eRes.reason));
  const missingDims = (fRes.status === 'rejected' || tRes.status === 'rejected') ? await missingCustomDimensions() : null;
  const error = errors.join('\n');

  return (
    <>
      
      <div className="pg">
        <h1>Tool funnels</h1>
        <p className="sub">Comparison tool and myth game, side by side. Source: GA4, events sent only by visitors who accepted analytics cookies.</p>
        <form className="bar" method="get">
          <label>Month
            <select name="month" defaultValue={month}>
              {ms.map((m) => <option key={m} value={m}>{monthLabel(m)}</option>)}
            </select>
          </label>
          <button className="b">Show</button>
          <span className="note">{start} to {end}. GA4 data can lag by up to 24–48 hours.</span>
        </form>
        {error && (
          <div className="err">
            {error}
            {missingDims && missingDims.length > 0 && (
              <div style={{ marginTop: 8 }}>
                <strong>Missing GA4 Event-scoped Custom Dimensions:</strong> <code>{missingDims.join(', ')}</code>
                <br />
                Create them in GA4 → Admin → Data display → Custom definitions (Scope: <b>Event</b>, Event parameter = exact name above).
              </div>
            )}
          </div>
        )}
        {data && (
          <>
            <div className="two">
              <section className="card">
                <h2>साधनों की तुलना · Comparison tool</h2>
                <Kpis r={data.compare} />
                {data.compare.dropOff && <div className="flag">Biggest drop-off: {data.compare.dropOff.from} → {data.compare.dropOff.to} ({pct(data.compare.dropOff.share)} lost)</div>}
                <h3>Funnel</h3><Funnel steps={data.compare.steps} />
                <h3>Result screen actions</h3><Bars rows={data.compare.actions} label={(k) => ACTION_LABEL[k] || k} />
                <h3>Most-compared pairs</h3><Bars rows={data.compare.pairs} alt />
                <h3>Most-chosen methods</h3><Bars rows={data.compare.methods} alt />
                <h3>First filter used</h3><Bars rows={data.compare.filters} alt />
              </section>
              <section className="card">
                <h2>सच या सुनी-सुनाई? · Myth game</h2>
                <Kpis r={data.game} />
                {data.game.dropOff && <div className="flag">Biggest drop-off: {data.game.dropOff.from} → {data.game.dropOff.to} ({pct(data.game.dropOff.share)} lost)</div>}
                <h3>Funnel</h3><Funnel steps={data.game.steps} />
                <h3>Result screen actions</h3><Bars rows={data.game.actions} label={(k) => ACTION_LABEL[k] || k} />
                <h3>Score spread (completed games)</h3><Bars rows={data.game.spread} alt label={(k) => 'Score ' + k} />
                <h3>Where the game was seen</h3><Bars rows={data.game.placements} alt label={(k) => (k === 'home_strip' ? 'Home page strip' : k === 'game_page' ? 'Game page' : k)} />
              </section>
            </div>
            <section className="card" style={{ marginTop: 20 }}>
              <h2>Myth awareness</h2>
              <p className="note" style={{ marginBottom: 10 }}>Share of answers that were correct, per card. A low rate on a myth card means many people still believe it.</p>
              <table>
                <thead>
                  <tr>
                    <th>#</th><th>Card</th><th>Truth</th><th style={{ textAlign: 'right' }}>Answers ({monthLabel(month)})</th>
                    <th style={{ textAlign: 'right' }}>Correct</th>
                    {trend?.months.map((m) => <th key={m} style={{ textAlign: 'right' }}>{m.slice(0, 4)}-{m.slice(4)}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {data.game.myth.map((c) => {
                    const t = trend?.cards.find((x) => x.id === c.id);
                    return (
                      <tr key={c.id}>
                        <td>{c.no}</td><td>{c.text}</td><td>{c.isFact ? 'Fact' : 'Myth'}</td>
                        <td className="n">{num(c.answers)}</td><td className="n"><b>{pct(c.correctRate)}</b></td>
                        {t?.byMonth.map((v, k) => <td key={k} className="n">{pct(v)}</td>)}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </section>
          </>
        )}
        {eRes.status === 'fulfilled' && (
          <section className="card" style={{ marginTop: 20 }}>
            <h2>Time on page</h2>
            <p className="note" style={{ marginBottom: 10 }}>People who kept each page on screen for 30 and 60 seconds or more (time with the tab hidden is not counted). Only visitors who allowed analytics cookies.</p>
            {engaged.length ? (
              <table>
                <thead><tr><th>Page</th><th style={{ textAlign: 'right' }}>Users</th><th style={{ textAlign: 'right' }}>30s+</th><th style={{ textAlign: 'right' }}>% 30s+</th><th style={{ textAlign: 'right' }}>60s+</th><th style={{ textAlign: 'right' }}>% 60s+</th></tr></thead>
                <tbody>
                  {engaged.map((r) => (
                    <tr key={r.path}>
                      <td>{r.path}</td><td className="n">{num(r.users)}</td>
                      <td className="n">{num(r.u30)}</td><td className="n">{pct(r.users ? r.u30 / r.users : null)}</td>
                      <td className="n">{num(r.u60)}</td><td className="n">{pct(r.users ? r.u60 / r.users : null)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <p className="note">No page data yet.</p>}
          </section>
        )}
      </div>
    </>
  );
}
