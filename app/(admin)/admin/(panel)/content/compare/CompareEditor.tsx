'use client';
import { useEffect, useState } from 'react';
import { api, BiText, DocBar, Msg, useDocActions, useUnsavedGuard, type DocState, type Role } from '../../ui';

type Side = Record<string, string | string[]>;
type Work = { methods: { k: string; hi: Side; en: Side }[]; filters: { k: string; hi: string; en: string; dhi: string; den: string }[]; rows: { k: string; hi: string; en: string }[] };

const FIELD: Record<string, string> = { name: 'Name', short: 'One-line summary (on the card)', what: 'What is it?', eff: 'How effective', when: 'When is it used', sti: 'Protects against STIs?', where: 'Where to get it (one per line)', pros: 'Benefits', cons: 'Drawbacks / limits' };
const toWork = (d: any): Work => ({
  methods: d.methods.map((m: any) => ({ k: m.k, hi: { ...m.hi }, en: { ...m.en } })),
  filters: d.filters.map((f: any) => ({ k: f.k, hi: f.hi, en: f.en, dhi: f.dhi, den: f.den })),
  rows: d.rows.map((r: any) => ({ k: r.k, hi: r.hi, en: r.en })),
});
const asText = (v: string | string[]) => (Array.isArray(v) ? v.join('\n') : v);

export default function CompareEditor({ role }: { role: Role }) {
  const [base, setBase] = useState<any>(null);
  const [state, setState] = useState<DocState | null>(null);
  const [work, setWork] = useState<Work | null>(null);
  const [saved, setSaved] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  useEffect(() => {
    api('/api/admin/cms/compare').then((d) => {
      setBase(d.base); setState(d.state);
      const w = toWork(d.state.draft ? { ...d.base, ...mergeBack(d.base, d.state.draft) } : d.live);
      setWork(w); setSaved(JSON.stringify(w));
    });
  }, []);
  const dirty = !!work && JSON.stringify(work) !== saved;
  useUnsavedGuard(dirty);
  const { busy, msg, run } = useDocActions('/api/admin/cms/compare', {}, work, setState, (a, s) => {
    if (a === 'saveDraft' || a === 'publish') setSaved(JSON.stringify(work));
    if (['discard', 'revert', 'restore'].includes(a)) { const w = toWork(mergeBack(base, s.draft ?? s.published)); setWork(w); setSaved(JSON.stringify(w)); }
  });
  if (!work || !state || !base) return <div className="pg">Loading…</div>;

  const setField = (k: string, f: string, v: { hi: string; en: string }) => {
    const b = base.methods.find((x: any) => x.k === k);
    const val = (lang: 'hi' | 'en', raw: string) => (Array.isArray(b[lang][f]) ? raw.split('\n') : raw);
    setWork({ ...work, methods: work.methods.map((m) => (m.k !== k ? m : { ...m, hi: { ...m.hi, [f]: val('hi', v.hi) }, en: { ...m.en, [f]: val('en', v.en) } })) });
  };

  return (
    <div className="pg narrow">
      <p className="crumbs"><a href="/admin">Content</a> › Comparison tool</p>
      <h1>साधनों की तुलना · Comparison tool</h1>
      <p className="sub"><a href="/saadhan-tulna" target="_blank" rel="noopener">Open the live tool ↗</a></p>
      <DocBar state={state} role={role} dirty={dirty} busy={busy} onAction={run}
        previews={[{ label: 'Preview Hindi', path: '/saadhan-tulna' }, { label: 'Preview English', path: '/en/saadhan-tulna' }]} />
      <Msg m={msg} />

      <section className="card">
        <h2>Methods</h2>
        <p className="note">Open a method to edit what the comparison table shows for it. Lines in list fields become bullet points.</p>
        {work.methods.map((m) => (
          <div className="rep" key={m.k}>
            <button className="acc" aria-expanded={open === m.k} onClick={() => setOpen(open === m.k ? null : m.k)}>
              <b>{m.hi.name as string}</b> · {m.en.name as string} <span>{open === m.k ? '▲' : '▼'}</span>
            </button>
            {open === m.k && Object.keys(base.methods.find((b: any) => b.k === m.k).hi).map((f) => (
              <BiText key={f} area={f !== 'name' && f !== 'short' && f !== 'eff' && f !== 'sti'} label={FIELD[f] || f} max={600}
                value={{ hi: asText(m.hi[f] ?? ''), en: asText(m.en[f] ?? '') }}
                onChange={(v) => setField(m.k, f, v)} />
            ))}
          </div>
        ))}
      </section>

      <section className="card">
        <h2>Filter buttons</h2>
        {work.filters.map((f, i) => (
          <div className="rep" key={f.k}>
            <BiText label={`Button ${i + 1}`} max={80} value={{ hi: f.hi, en: f.en }} onChange={(v) => setWork({ ...work, filters: work.filters.map((x) => (x.k === f.k ? { ...x, hi: v.hi, en: v.en } : x)) })} />
            <BiText label="Line shown when selected" max={200} value={{ hi: f.dhi, en: f.den }} onChange={(v) => setWork({ ...work, filters: work.filters.map((x) => (x.k === f.k ? { ...x, dhi: v.hi, den: v.en } : x)) })} />
          </div>
        ))}
      </section>

      <section className="card">
        <h2>Table row labels</h2>
        {work.rows.map((r) => (
          <BiText key={r.k} label={r.en} max={120} value={{ hi: r.hi, en: r.en }} onChange={(v) => setWork({ ...work, rows: work.rows.map((x) => (x.k === r.k ? { ...x, ...v } : x)) })} />
        ))}
      </section>
    </div>
  );
}

/** a stored edit document lists every method/filter/row; fall back to base where missing */
function mergeBack(base: any, e: any) {
  if (!e) return base;
  return {
    methods: base.methods.map((m: any) => { const x = e.methods?.find((y: any) => y.k === m.k); return x ? { ...m, hi: { ...m.hi, ...x.hi }, en: { ...m.en, ...x.en } } : m; }),
    filters: base.filters.map((f: any) => ({ ...f, ...(e.filters?.find((y: any) => y.k === f.k) || {}) })),
    rows: base.rows.map((r: any) => { const x = e.rows?.find((y: any) => y.k === r.k); return x ? { ...r, hi: x.hi, en: x.en } : r; }),
  };
}
