'use client';
/* साधनों की तुलना — filter, pick any 2, compare, save as PDF. Port of the approved prototype (compare.js). */
import { useEffect, useRef, useState } from 'react';
import { track, setResultTool, onceHalfVisible, FILTER_NAMES } from '@/lib/analytics';
import { localize, type Lang } from '@/lib/site';

type Side = Record<string, string | string[]>;
type Method = { k: string; icon: string; href: string; tags: string[]; hi: Side; en: Side };
type Filter = { k: string; hi: string; en: string; dhi: string; den: string };
type Row = { k: string; hi: string; en: string; star: number };
type CompareData = { methods: Method[]; filters: Filter[]; rows: Row[] };
const TOOL = 'compare_tool' as const;

const scrollBehavior = (): ScrollBehavior =>
  typeof window !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';

export default function CompareTool({ lang, data: D }: { lang: Lang; data: CompareData }) {
  const T = (h: string, e: string) => (lang === 'en' ? e : h);
  const side = (m: Method) => (lang === 'en' ? m.en : m.hi);
  const [filter, setFilter] = useState('all');
  const [sel, setSel] = useState<string[]>([]);
  const [shown, setShown] = useState<string[] | null>(null);
  const started = useRef(false);
  const toolRef = useRef<HTMLDivElement>(null);
  const resRef = useRef<HTMLDivElement>(null);

  // ?m=antara preselects a method (links from each method page)
  useEffect(() => {
    const pre = new URLSearchParams(location.search).get('m');
    if (pre && D.methods.some((m) => m.k === pre)) setSel([pre]);
  }, []);

  useEffect(() => {
    if (!toolRef.current) return;
    return onceHalfVisible(toolRef.current, () => track('tool_view', { tool_name: TOOL, page: location.pathname }));
  }, []);
  useEffect(() => () => setResultTool(null), []);

  function start(f: string) {
    if (started.current) return;
    started.current = true;
    track('tool_start', { tool_name: TOOL, filter: FILTER_NAMES[f] || f });
  }

  function chooseFilter(k: string) {
    start(k);
    setFilter(k);
  }

  function toggle(k: string) {
    start(filter);
    const n = sel.indexOf(k);
    let next: string[];
    if (n > -1) next = sel.filter((x) => x !== k);
    else {
      next = sel.length === 2 ? [sel[1], k] : [...sel, k];
      track('method_select', { tool_name: TOOL, method: k, slot: next.length });
    }
    setSel(next);
  }

  function compare() {
    if (sel.length !== 2) return;
    setShown(sel);
    track('tool_complete', { tool_name: TOOL, method_pair: [...sel].sort().join('_vs_') });
    setResultTool(TOOL);
    requestAnimationFrame(() => resRef.current?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' }));
    setTimeout(() => window.dispatchEvent(new Event('vk-reveal')), 50);
  }

  function reset() {
    track('result_action', { tool_name: TOOL, action: 'new_selection' });
    setResultTool(null);
    setSel([]);
    setFilter('all');
    setShown(null);
    document.getElementById('cstart')?.scrollIntoView({ behavior: scrollBehavior() });
  }

  function pdf() {
    track('result_action', { tool_name: TOOL, action: 'pdf_download' });
    window.print();
  }

  const f = D.filters.find((x) => x.k === filter)!;
  const hint =
    sel.length === 2 ? T('दोनों साधन चुन लिए गए हैं।', 'Both methods are selected.')
    : sel.length === 1 ? T('एक और साधन चुनें।', 'Pick one more method.')
    : T('पहले साधन पर टैप करें, फिर दूसरे पर।', 'Tap the first method, then the second.');

  const cell = (v: string | string[]) =>
    Array.isArray(v) ? (v.length > 1 ? <ul>{v.map((y, i) => <li key={i}>{y}</li>)}</ul> : v[0]) : v;

  const ms = shown ? shown.map((k) => D.methods.find((m) => m.k === k)!) : [];

  return (
    <div className="wrap layout" style={{ gridTemplateColumns: 'minmax(0,1fr)' }}>
      <div className="cmp" ref={toolRef}>
        <div className="step noprint" id="cstart">
          <h2><i>1</i><span className={lang} lang={lang}>{T('किस तरह का साधन ढूंढ रहे हैं?', 'What kind of method are you looking for?')}</span></h2>
          <div className="chips" id="CF" role="group">
            {D.filters.map((x) => (
              <button key={x.k} type="button" className={'chip' + (x.k === filter ? ' on' : '')} data-k={x.k} aria-pressed={x.k === filter} onClick={() => chooseFilter(x.k)}>
                {T(x.hi, x.en)}
              </button>
            ))}
          </div>
          <p className="flt" id="CFT" aria-live="polite">{T(f.dhi, f.den)}</p>
        </div>

        <div className="step noprint">
          <h2><i>2</i><span className={lang} lang={lang}>{T('कोई भी 2 साधन चुनें', 'Pick any 2 methods')}</span></h2>
          <div className="pick" id="CL">
            {D.methods.map((m) => {
              const show = filter === 'all' || m.tags.includes(filter);
              const n = sel.indexOf(m.k);
              return (
                <button key={m.k} type="button" className={'pk' + (n > -1 ? ' sel' : '')} data-k={m.k} data-n={n + 1} aria-pressed={n > -1} hidden={!show} onClick={() => toggle(m.k)}>
                  <span className="ic" dangerouslySetInnerHTML={{ __html: m.icon }} />
                  <span><b>{side(m).name as string}</b><small>{side(m).short as string}</small></span>
                </button>
              );
            })}
          </div>
          <div className="cbar">
            <button className="btn dark" id="CGO" type="button" disabled={sel.length !== 2} onClick={compare}>
              <span className={lang} lang={lang}>{T('चुने गए 2 साधनों की तुलना देखें', 'Compare the 2 methods')}</span> ⇄
            </button>
            <span className="hint" id="CH" aria-live="polite">{hint}</span>
          </div>
        </div>

        <div className="step cres" id="CR" hidden={!shown} ref={resRef}>
          <div className="printhead">Vikalp · <span className={lang} lang={lang}>{T('साधनों की तुलना', 'Method comparison')}</span> · 1800 202 5862</div>
          <h2><i>3</i><span className={lang} lang={lang}>{T('चुने गए साधनों की तुलना', 'Your comparison')}</span></h2>
          <table className="ctable" id="CT">
            {shown && (
              <>
                <thead>
                  <tr>
                    <th>{T('तुलना', 'Compare')}</th>
                    {ms.map((m) => <th key={m.k}>{side(m).name as string}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {D.rows.map((r) => (
                    <tr key={r.k}>
                      <th scope="row">{T(r.hi, r.en)}{r.star ? <span className="star">*</span> : null}</th>
                      {ms.map((m) => {
                        const name = side(m).name as string;
                        const x = r.k === 'link'
                          ? <a href={localize(m.href, lang)} onClick={() => track('result_action', { tool_name: TOOL, action: 'method_page' })}>{name} →</a>
                          : cell(side(m)[r.k]);
                        return (
                          <td key={m.k} data-m={name} className={r.k === 'eff' ? 'effc' : undefined}>
                            {r.k === 'eff' ? <span className="eff">{x}</span> : x}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </>
            )}
          </table>
          <p className="src" style={{ marginTop: 8 }}>
            <span className="star">*</span> <span className={lang} lang={lang}>{T('सही और नियमित इस्तेमाल पर', 'With correct and consistent use')}</span>
          </p>
          <div className="cbar noprint">
            <button className="btn" id="CPDF" type="button" onClick={pdf}>
              <span className={lang} lang={lang}>{T('PDF डाउनलोड करें', 'Download PDF')}</span> ↓
            </button>
            <button className="btn" id="CRS" type="button" style={{ background: 'var(--surf)', color: 'var(--ink)' }} onClick={reset}>
              ↻ <span className={lang} lang={lang}>{T('नया चुनाव करें', 'Start again')}</span>
            </button>
          </div>
        </div>

        <p className="note noprint">
          <span className={lang} lang={lang}>
            {T('अब भी तय नहीं कर पा रहीं? सखी से बात करें: सखी हेल्पलाइन 1800 202 5862 (मुफ़्त), सुबह 8 से रात 8 बजे तक', 'Still not sure? Talk to Sakhi: Sakhi Helpline 1800 202 5862 (free), 8 am to 8 pm')}
          </span>
        </p>
        <p className="noprint">
          <a className="more" href={localize('/garbhnirodh-ke-saadhan', lang)}>
            <span className={lang} lang={lang}>{T('सभी साधनों पर विस्तार से जानकारी', 'Full details on every method')}</span> →
          </a>
        </p>
      </div>
    </div>
  );
}
