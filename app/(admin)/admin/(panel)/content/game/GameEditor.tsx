'use client';
import { useEffect, useState } from 'react';
import { api, BiText, DocBar, Msg, useDocActions, useUnsavedGuard, type DocState, type Role } from '../../ui';

type Card = { id: string; hi: string; en: string; ans: boolean; whi: string; wen: string };
type Band = { min?: number; bhi: string; ben: string; mhi: string; men: string };
type Game = { intro: { hi: string; en: string }; cards: Card[]; bands: Band[] };

const toWork = (g: any): Game => ({ intro: g.intro, cards: g.cards.map((c: Card) => ({ id: c.id, hi: c.hi, en: c.en, ans: c.ans, whi: c.whi, wen: c.wen })), bands: g.bands.map((b: Band) => ({ bhi: b.bhi, ben: b.ben, mhi: b.mhi, men: b.men })) });

export default function GameEditor({ role }: { role: Role }) {
  const [base, setBase] = useState<any>(null);
  const [state, setState] = useState<DocState | null>(null);
  const [work, setWork] = useState<Game | null>(null);
  const [saved, setSaved] = useState('');
  const load = () => api('/api/admin/cms/game').then((d) => {
    setBase(d.base); setState(d.state);
    const w = toWork(d.state.draft ?? d.state.published ?? d.base);
    setWork(w); setSaved(JSON.stringify(w));
  });
  useEffect(() => { load(); }, []);
  const dirty = !!work && JSON.stringify(work) !== saved;
  useUnsavedGuard(dirty);
  const { busy, msg, run } = useDocActions('/api/admin/cms/game', {}, work, setState, (a, s) => {
    if (a === 'saveDraft' || a === 'publish') setSaved(JSON.stringify(work));
    if (['discard', 'revert', 'restore'].includes(a)) { const w = toWork(s.draft ?? s.published ?? base); setWork(w); setSaved(JSON.stringify(w)); }
  });
  if (!work || !state) return <div className="pg">Loading…</div>;
  const setCard = (i: number, p: Partial<Card>) => setWork({ ...work, cards: work.cards.map((c, j) => (j === i ? { ...c, ...p } : c)) });
  const MIN = [80, 50, 0];

  return (
    <div className="pg narrow">
      <p className="crumbs"><a href="/admin">Content</a> › Myth game</p>
      <h1>सच या सुनी-सुनाई? · Myth game</h1>
      <p className="sub"><a href="/sach-ya-suni-sunayi" target="_blank" rel="noopener">Play the live game ↗</a></p>
      <DocBar state={state} role={role} dirty={dirty} busy={busy} onAction={run}
        previews={[{ label: 'Preview Hindi', path: '/sach-ya-suni-sunayi' }, { label: 'Preview English', path: '/en/sach-ya-suni-sunayi' }]} />
      <Msg m={msg} />
      <div className="flag">The game always has {base.cards.length} cards, so scores and the analytics stay comparable. The card ID is what GA4 reports for each card: keep it when you only reword a card; give a new ID when the card becomes a different myth.</div>

      <section className="card">
        <h2>Introduction</h2>
        <BiText area label="Start screen text" max={300} value={work.intro} onChange={(v) => setWork({ ...work, intro: v })} />
      </section>

      {work.cards.map((c, i) => (
        <section className="card" key={i}>
          <div className="row-h">
            <h2>Card {i + 1}</h2>
            <label className="inline">Card ID <input value={c.id} onChange={(e) => setCard(i, { id: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_') })} style={{ width: 220 }} /></label>
          </div>
          <BiText label="What people say (the statement)" max={300} value={{ hi: c.hi, en: c.en }} onChange={(v) => setCard(i, { hi: v.hi, en: v.en })} />
          <fieldset className="bif">
            <legend>Right answer</legend>
            <label className="chk"><input type="radio" name={'ans' + i} checked={c.ans} onChange={() => setCard(i, { ans: true })} /> सच · Fact</label>
            <label className="chk"><input type="radio" name={'ans' + i} checked={!c.ans} onChange={() => setCard(i, { ans: false })} /> सुनी-सुनाई · Myth</label>
          </fieldset>
          <BiText area label="Explanation shown after answering" max={600} value={{ hi: c.whi, en: c.wen }} onChange={(v) => setCard(i, { whi: v.hi, wen: v.en })} />
        </section>
      ))}

      <section className="card">
        <h2>Result messages</h2>
        {work.bands.map((b, i) => (
          <div className="rep" key={i}>
            <b>Score {MIN[i]}{i === 0 ? '–100' : i === 1 ? '–79' : '–49'}</b>
            <BiText label="Badge" max={60} value={{ hi: b.bhi, en: b.ben }} onChange={(v) => setWork({ ...work, bands: work.bands.map((x, j) => (j === i ? { ...x, bhi: v.hi, ben: v.en } : x)) })} />
            <BiText label="Message" max={300} value={{ hi: b.mhi, en: b.men }} onChange={(v) => setWork({ ...work, bands: work.bands.map((x, j) => (j === i ? { ...x, mhi: v.hi, men: v.en } : x)) })} />
          </div>
        ))}
      </section>
    </div>
  );
}
