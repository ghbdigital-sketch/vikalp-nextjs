'use client';
import { useEffect, useMemo, useState } from 'react';
import { api, RichField, BiText, DocBar, Msg, useDocActions, useUnsavedGuard, type Bi, type DocState, type Role } from '../../../ui';

type Block = { k: string; where: string; section: string; hi: string; en: string };
type Link = { l: string; href: string; label: string };
type Item = { q: string; kind: 'faq' | 'card'; title: string; group: string };
type FaqAdded = { id: string; after: string; q: Bi; a: Bi };
type Edits = { blocks: Record<string, Partial<Bi>>; links: Record<string, string>; meta: { title?: Bi; description?: Bi }; hidden: string[]; faqAdded: FaqAdded[] };
type Data = { page: { key: string; route: string; title: Bi; description: Bi; tool: string | null }; blocks: Block[]; links: Link[]; items: Item[]; state: DocState };

const empty = (): Edits => ({ blocks: {}, links: {}, meta: {}, hidden: [], faqAdded: [] });
const norm = (e: any): Edits => ({ ...empty(), ...(e || {}) });
const plain = (h: string) => h.replace(/<br\s*\/?>/g, ' ').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').trim();
const rid = () => Math.random().toString(36).slice(2, 10);

export default function PageEditor({ pageKey, role }: { pageKey: string; role: Role }) {
  const [data, setData] = useState<Data | null>(null);
  const [state, setState] = useState<DocState | null>(null);
  const [work, setWork] = useState<Edits>(empty());
  const [saved, setSaved] = useState('');
  const [tab, setTab] = useState<'text' | 'seo' | 'links' | 'items'>('text');
  const [q, setQ] = useState('');
  const [onlyChanged, setOnlyChanged] = useState(false);
  const [loadErr, setLoadErr] = useState('');

  const load = () => api<Data>('/api/admin/cms/page?key=' + pageKey).then((d) => {
    setData(d); setState(d.state);
    const w = norm(d.state.draft ?? d.state.published);
    setWork(w); setSaved(JSON.stringify(w));
  }).catch((e) => setLoadErr(e.message));
  useEffect(() => { load(); }, [pageKey]); // eslint-disable-line react-hooks/exhaustive-deps

  const dirty = !!data && JSON.stringify(work) !== saved;
  useUnsavedGuard(dirty);
  const { busy, msg, run } = useDocActions('/api/admin/cms/page', { key: pageKey }, work, setState, (a, s) => {
    if (a === 'saveDraft' || a === 'publish') setSaved(JSON.stringify(work));
    if (a === 'discard' || a === 'revert' || a === 'restore') { const w = norm(s.draft ?? s.published); setWork(w); setSaved(JSON.stringify(w)); }
  });

  const sections = useMemo(() => {
    if (!data) return [];
    const needle = q.trim().toLowerCase();
    const list = data.blocks.filter((b) => {
      if (onlyChanged && !work.blocks[b.k]) return false;
      if (!needle) return true;
      const v = work.blocks[b.k] || {};
      return (plain(v.hi ?? b.hi) + ' ' + plain(v.en ?? b.en) + ' ' + b.section).toLowerCase().includes(needle);
    });
    const out: [string, Block[]][] = [];
    list.forEach((b) => { const last = out[out.length - 1]; if (last && last[0] === b.section) last[1].push(b); else out.push([b.section, [b]]); });
    return out;
  }, [data, q, onlyChanged, work.blocks]);

  if (loadErr) return <div className="pg"><div className="err">{loadErr}</div></div>;
  if (!data || !state) return <div className="pg">Loading…</div>;

  const setBlock = (b: Block, lang: 'hi' | 'en', v: string) => {
    const cur = { ...(work.blocks[b.k] || {}) };
    if (plain(v) === plain(b[lang]) && v.replace(/\s+/g, ' ') === b[lang].replace(/\s+/g, ' ')) delete cur[lang]; else cur[lang] = v;
    const blocks = { ...work.blocks };
    if (Object.keys(cur).length) blocks[b.k] = cur; else delete blocks[b.k];
    setWork({ ...work, blocks });
  };
  const resetBlock = (b: Block) => { const blocks = { ...work.blocks }; delete blocks[b.k]; setWork({ ...work, blocks }); };
  const changedCount = Object.keys(work.blocks).length;
  const faqs = data.items.filter((i) => i.kind === 'faq');
  const cards = data.items.filter((i) => i.kind === 'card');
  const strip = (t: string) => t.replace(/\s*\|\s*Vikalp$/, '');

  return (
    <div className="pg">
      <p className="crumbs"><a href="/admin">Content</a> › {strip(data.page.title.en)}</p>
      <h1>{strip(data.page.title.hi)}</h1>
      <p className="sub"><code>{data.page.route}</code> · <a href={data.page.route} target="_blank" rel="noopener">View live ↗</a> · <a href={'/en' + (data.page.route === '/' ? '' : data.page.route)} target="_blank" rel="noopener">English live ↗</a></p>
      {data.page.tool && <div className="flag">The {data.page.tool === 'game' ? 'game cards' : 'comparison table'} on this page are edited under <a href={'/admin/content/' + data.page.tool}>{data.page.tool === 'game' ? 'Myth game' : 'Comparison tool'}</a>.</div>}

      <DocBar state={state} role={role} dirty={dirty} busy={busy} onAction={run}
        previews={[{ label: 'Preview Hindi', path: data.page.route }, { label: 'Preview English', path: '/en' + (data.page.route === '/' ? '' : data.page.route) }]} />
      <Msg m={msg} />

      <div className="tabs" role="tablist">
        {([['text', `Text (${data.blocks.length})`], ['seo', 'Search (SEO)'], ...(data.links.length ? [['links', `Video & external links (${data.links.length})`]] : []), ...(data.items.length ? [['items', faqs.length ? `FAQs (${faqs.length + work.faqAdded.length})` : `Article cards (${cards.length})`]] : [])] as [typeof tab, string][]).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>
        ))}
      </div>

      {tab === 'text' && (
        <>
          <div className="bar sticky-tools">
            <label>Find text<input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Hindi or English words…" /></label>
            <label className="chk"><input type="checkbox" checked={onlyChanged} onChange={(e) => setOnlyChanged(e.target.checked)} /> Only changed ({changedCount})</label>
            <span className="note">Hindi and English side by side. Edit the words only; the design stays the same. Enter adds a line break.</span>
          </div>
          {sections.map(([sec, blocks]) => (
            <section key={sec + blocks[0].k} className="card blk-sec">
              <h3>{sec}</h3>
              {blocks.map((b) => {
                const v = work.blocks[b.k] || {};
                const ch = !!work.blocks[b.k];
                return (
                  <div key={b.k} className={'blk' + (ch ? ' ch' : '')}>
                    <div className="blk-h"><span>{b.where}</span>{ch && <><em>changed</em><button className="lnk" onClick={() => resetBlock(b)}>undo change</button></>}</div>
                    <div className="pair">
                      <RichField lang="hi" value={v.hi ?? b.hi} changed={v.hi !== undefined} onChange={(x) => setBlock(b, 'hi', x)} />
                      <RichField lang="en" value={v.en ?? b.en} changed={v.en !== undefined} onChange={(x) => setBlock(b, 'en', x)} />
                    </div>
                  </div>
                );
              })}
            </section>
          ))}
          {!sections.length && <p className="note">No text matches.</p>}
        </>
      )}

      {tab === 'seo' && (
        <section className="card">
          <p className="note" style={{ marginBottom: 12 }}>What Google shows in search results. Leave a field empty to keep the approved text shown in grey. Titles: about 60 characters; descriptions: about 155.</p>
          <BiText label="Page title (browser tab and Google headline)" max={120} value={work.meta.title || { hi: '', en: '' }} onChange={(t) => setWork({ ...work, meta: { ...work.meta, title: t } })} />
          <p className="note">Approved: {data.page.title.hi} · {data.page.title.en}</p>
          <BiText area label="Meta description (Google snippet)" max={320} value={work.meta.description || { hi: '', en: '' }} onChange={(t) => setWork({ ...work, meta: { ...work.meta, description: t } })} />
          <p className="note">Approved: {data.page.description.hi} · {data.page.description.en}</p>
        </section>
      )}

      {tab === 'links' && (
        <section className="card">
          <p className="note" style={{ marginBottom: 12 }}>For example, replace the YouTube channel link with a specific video. Must start with https://</p>
          <table className="list">
            <thead><tr><th>Where</th><th>Link address</th><th></th></tr></thead>
            <tbody>
              {data.links.map((l) => {
                const v = work.links[l.l] ?? l.href;
                return (
                  <tr key={l.l}>
                    <td>{l.label || l.l}</td>
                    <td style={{ width: '60%' }}><input type="url" value={v} style={{ width: '100%' }} onChange={(e) => { const links = { ...work.links }; if (e.target.value === l.href) delete links[l.l]; else links[l.l] = e.target.value; setWork({ ...work, links }); }} /></td>
                    <td className="n"><a href={v} target="_blank" rel="noopener">Test ↗</a></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      )}

      {tab === 'items' && (
        <section className="card">
          {faqs.length > 0 ? <>
            <p className="note" style={{ marginBottom: 12 }}>Hide a question, or add a new one after it. To change the words of an existing question or answer, use the Text tab. Hidden and new questions update the page and Google's FAQ data.</p>
            <table className="list">
              <thead><tr><th>Group</th><th>Question</th><th>Show</th><th></th></tr></thead>
              <tbody>
                {faqs.map((f) => {
                  const hidden = work.hidden.includes(f.q);
                  const added = work.faqAdded.filter((a) => a.after === f.q);
                  return [
                    <tr key={f.q} className={hidden ? 'dimrow' : ''}>
                      <td><small>{f.group}</small></td><td>{f.title}</td>
                      <td><input type="checkbox" aria-label="Show this question" checked={!hidden} onChange={(e) => setWork({ ...work, hidden: e.target.checked ? work.hidden.filter((x) => x !== f.q) : [...work.hidden, f.q] })} /></td>
                      <td className="n"><button className="b ghost sm" onClick={() => setWork({ ...work, faqAdded: [...work.faqAdded, { id: rid(), after: f.q, q: { hi: '', en: '' }, a: { hi: '', en: '' } }] })}>+ Add question after</button></td>
                    </tr>,
                    ...added.map((a) => (
                      <tr key={a.id} className="newrow"><td colSpan={4}>
                        <div className="row-h"><b>New question</b><button className="lnk" onClick={() => setWork({ ...work, faqAdded: work.faqAdded.filter((x) => x.id !== a.id) })}>remove</button></div>
                        <BiText label="Question" max={300} value={a.q} onChange={(v) => setWork({ ...work, faqAdded: work.faqAdded.map((x) => x.id === a.id ? { ...x, q: v } : x) })} />
                        <div className="pair">
                          <RichField lang="hi" label="उत्तर (हिंदी)" value={a.a.hi} onChange={(v) => setWork({ ...work, faqAdded: work.faqAdded.map((x) => x.id === a.id ? { ...x, a: { ...x.a, hi: v } } : x) })} />
                          <RichField lang="en" label="Answer (English)" value={a.a.en} onChange={(v) => setWork({ ...work, faqAdded: work.faqAdded.map((x) => x.id === a.id ? { ...x, a: { ...x.a, en: v } } : x) })} />
                        </div>
                      </td></tr>
                    )),
                  ];
                })}
              </tbody>
            </table>
          </> : <>
            <p className="note" style={{ marginBottom: 12 }}>Hide article cards, for example a "coming soon" card once the real article is published. New articles from the CMS appear first automatically.</p>
            <table className="list">
              <thead><tr><th>Card</th><th>Type</th><th>Show</th></tr></thead>
              <tbody>{cards.map((c) => {
                const hidden = work.hidden.includes(c.q);
                return <tr key={c.q} className={hidden ? 'dimrow' : ''}><td>{c.title}</td><td><small>{c.group}</small></td>
                  <td><input type="checkbox" aria-label="Show this card" checked={!hidden} onChange={(e) => setWork({ ...work, hidden: e.target.checked ? work.hidden.filter((x) => x !== c.q) : [...work.hidden, c.q] })} /></td></tr>;
              })}</tbody>
            </table>
          </>}
        </section>
      )}
    </div>
  );
}
