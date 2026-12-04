'use client';
/* सच या सुनी-सुनाई? — myth-or-fact game. Port of the approved prototype (game.js), same markup and classes. */
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { track, setResultTool, onceHalfVisible } from '@/lib/analytics';
import { localize, type Lang } from '@/lib/site';

type Card = { id: string; hi: string; en: string; ans: boolean; whi: string; wen: string };
type Band = { min: number; bhi: string; ben: string; mhi: string; men: string };
type GameData = { cards: Card[]; bands: Band[]; intro: { hi: string; en: string }; next: { hi: string; en: string; href: string }[] };
const TOOL = 'myth_game' as const;

type Bench = { show: boolean; pct: Record<string, number> } | null;

const fx = () => (typeof window !== 'undefined' ? (window as any) : {});
const bandSlug = (b: Band) => b.ben.toLowerCase().replace(/[^a-z]+/g, '_').replace(/^_|_$/g, '');
/** result-screen links -> result_action values in the analytics spec */
const NEXT_ACTION: Record<string, string> = {
  '/sach-aur-mithak': 'myths_page',
  '/garbhnirodh-ke-saadhan/paramparik-tarike': 'safe_days_page',
  '/saadhan-tulna': 'compare_tool',
};

function star() {
  let p = '';
  for (let k = 0; k < 24; k++) {
    const r = k % 2 ? 40 : 49, a = (k * Math.PI) / 12;
    p += (k ? 'L' : 'M') + (50 + r * Math.cos(a)).toFixed(1) + ' ' + (50 + r * Math.sin(a)).toFixed(1);
  }
  return p + 'Z';
}
const STAR = star();

export default function GameTool({ lang, data: D }: { lang: Lang; data: GameData }) {
  const N = D.cards.length;
  const T = (h: string, e: string) => (lang === 'en' ? e : h);
  const lab = (x: boolean) => (x ? T('सच', 'Fact') : T('सुनी-सुनाई', 'Myth'));

  const [state, setState] = useState<'start' | 'play' | 'result'>('start');
  const [i, setI] = useState(0);
  const [correct, setCorrect] = useState(0);
  const [streak, setStreak] = useState(0);
  const [best, setBest] = useState(0);
  const [res, setRes] = useState<boolean[]>([]);
  const [ans, setAns] = useState<boolean | null>(null);
  const [flipOn, setFlipOn] = useState(false);
  const [wob, setWob] = useState(false);
  const [fire, setFire] = useState(false);
  const [peek, setPeek] = useState<number | null>(null);
  const [bench, setBench] = useState<Bench>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const scoreRef = useRef<HTMLSpanElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);

  // tool_view: game on screen, once per page view
  useEffect(() => {
    if (!rootRef.current) return;
    return onceHalfVisible(rootRef.current, () => track('tool_view', { tool_name: TOOL, placement: 'game_page' }));
  }, []);

  // "better than X% of players" comes from the admin-managed benchmark
  useEffect(() => {
    fetch('/api/game-benchmark').then((r) => (r.ok ? r.json() : null)).then(setBench).catch(() => setBench(null));
  }, []);

  useEffect(() => { setResultTool(state === 'result' ? TOOL : null); }, [state]);
  useEffect(() => () => setResultTool(null), []);

  const score = Math.round((correct / N) * 100);
  const band = D.bands.find((b) => score >= b.min)!;

  // result screen: count-up, confetti, tool_complete
  useEffect(() => {
    if (state !== 'result') return;
    track('tool_complete', { tool_name: TOOL, score, score_band: bandSlug(band) });
    const w = fx();
    if (scoreRef.current) {
      if (w.countUp) w.countUp(scoreRef.current, score, 1300);
      else scoreRef.current.textContent = String(score);
    }
    if (score >= 50) setTimeout(() => w.FX && w.FX.rain(), 500);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);

  function begin() {
    setI(0); setCorrect(0); setStreak(0); setBest(0); setRes([]); setAns(null);
    setFlipOn(false); setWob(false); setFire(false); setPeek(null);
    setState('play');
    track('tool_start', { tool_name: TOOL });
  }

  function restart(fromResult: boolean) {
    if (fromResult) track('result_action', { tool_name: TOOL, action: 'play_again' });
    begin();
    scrollTo(0, 0);
  }

  function pick(a: boolean, e: MouseEvent<HTMLButtonElement>) {
    if (ans !== null) return;
    const c = D.cards[i];
    const ok = a === c.ans;
    const ns = ok ? streak + 1 : 0;
    setAns(a);
    setRes((r) => [...r, ok]);
    if (ok) { setCorrect((x) => x + 1); setStreak(ns); setBest((b) => Math.max(b, ns)); } else setStreak(0);
    track('card_answer', { tool_name: TOOL, card_no: i + 1, card_id: c.id, answer: a ? 'sach' : 'suni', is_correct: ok ? 'true' : 'false' });

    const w = fx();
    w.buzz && w.buzz(ok ? 30 : [60, 40, 60]);
    const FL = document.getElementById('FL');
    if (FL) { FL.className = 'flash'; void FL.offsetWidth; FL.className = 'flash ' + (ok ? 'ok' : 'no'); }
    const r = e.currentTarget.getBoundingClientRect();
    setTimeout(() => setFlipOn(true), 30);
    if (!ok) setTimeout(() => setWob(true), 600);
    if (ok && w.FX) {
      w.FX.burst(r.left + r.width / 2, r.top, { n: 90, up: true, spread: Math.PI * 0.9, v: 11 });
      if (ns >= 3) setTimeout(() => w.FX.burst(innerWidth / 2, innerHeight * 0.35, { n: 60, v: 9 }), 350);
      setFire(true);
    }
    setTimeout(() => nextRef.current && nextRef.current.focus({ preventScroll: true }), 500);
  }

  function nxt() {
    setAns(null); setFlipOn(false); setWob(false); setFire(false);
    if (i + 1 >= N) setState('result');
    else setI(i + 1);
  }

  const tiles = (click: boolean) => (
    <div className="tiles">
      {D.cards.map((_, k) => {
        const cls = k < res.length ? (res[k] ? 'r' : 'w') : k === i && state === 'play' ? 'c' : '';
        const txt = k < res.length ? (res[k] ? '✓' : '✕') : k + 1;
        return click ? (
          <button key={k} type="button" onClick={() => setPeek(k)} aria-label={String(k + 1)} className={cls}>{txt}</button>
        ) : (
          <button key={k} type="button" tabIndex={-1} aria-hidden="true" className={cls}>{txt}</button>
        );
      })}
    </div>
  );

  const board = (
    <aside className="board">
      <div className="lab">{T('स्कोरबोर्ड', 'SCOREBOARD')}</div>
      <div className="sc"><b id="PT">{correct}</b><span>/ {N} {T('सही', 'correct')}</span></div>
      <div className="meter">
        <div className="lb">
          <span>{T('लगातार सही', 'STREAK')}</span>
          <span><span className={'fire' + (fire ? ' go' : '')} id="FI">🔥</span> ×{streak}</span>
        </div>
        <div className="bar"><i style={{ width: Math.min(100, (streak / 5) * 100) + '%' }}></i></div>
      </div>
      {tiles(false)}
    </aside>
  );

  let body;
  if (state === 'start') {
    body = (
      <div className="start">
        <div>
          <div className="lab">{T('सखी का खेल', "SAKHI'S QUIZ")}</div>
          <h1 className="big">{T('सच', 'Myth')}<span className="l2">{T('या सुनी-सुनाई?', 'or fact?')}</span></h1>
          <p>{T(D.intro.hi, D.intro.en)}</p>
          <div className="facts">
            <div><b>{N}</b>{T('कार्ड', 'questions')}</div>
            <div><b>2</b>{T('मिनट', 'minutes')}</div>
            <div><b>0</b>{T('लॉगिन', 'login')}</div>
          </div>
          <button type="button" className="btn nextb" id="ST" onClick={begin}>{T('खेल शुरू करें', 'Start the game')} ▶</button>
        </div>
        <div className="deck" aria-hidden="true"><span>✕</span><span>✓</span><span>?</span></div>
      </div>
    );
  } else if (state === 'play') {
    const c = D.cards[i];
    const ok = ans !== null && ans === c.ans;
    body = (
      <div className="gg">
        <div>
          <div className="gh">
            <span className="k">{T('कार्ड', 'CARD')} {String(i + 1).padStart(2, '0')} / {N}</span>
            <span className="mini">✓ {correct}</span>
            <button type="button" className="rst" onClick={() => restart(false)}>↻ {T('शुरू से खेलें', 'Restart')}</button>
          </div>
          <div className="scene" key={i}>
            <div className={'flip' + (ans === null ? ' in' : '') + (flipOn ? ' on' : '') + (wob ? ' wob' : '')} id="FP">
              <div className="face front">
                <span className="k">{T('लोग कहते हैं…', 'PEOPLE SAY…')}</span>
                <div className="s">"{T(c.hi, c.en).replace(/^"|"$/g, '')}"</div>
                <span className="q2">{T('आपको क्या लगता है?', 'What do you think?')}</span>
                <span className="qm" aria-hidden="true">?</span>
              </div>
              <div className={'face back ' + (ok ? 'ok' : 'no')} aria-live="polite">
                {ans !== null && (
                  <>
                    <div className="rb"><i>{ok ? '✓' : '✗'}</i>{ok ? T('आपका जवाब सही है!', 'You got it right!') : T('आपका जवाब ग़लत है', 'Not quite right')}</div>
                    <div className="ansl">
                      <div><small>{T('आपने चुना', 'You chose')}</small><b className={ok ? 'y' : 'n'}>{lab(ans)}</b></div>
                      <div><small>{T('सही उत्तर', 'Right answer')}</small><b className="y">{lab(c.ans)}</b></div>
                    </div>
                    <p>{T(c.whi, c.wen)}</p>
                  </>
                )}
              </div>
            </div>
          </div>
          <div id="BT">
            {ans === null ? (
              <div className="two">
                <button type="button" className="bt" onClick={(e) => pick(true, e)}>{T('यह सच है', "It's a fact")}</button>
                <button type="button" className="bf" onClick={(e) => pick(false, e)}>{T('यह सुनी-सुनाई है', "It's a myth")}</button>
              </div>
            ) : (
              <button type="button" ref={nextRef} className="btn dark nextb" id="NX" onClick={nxt}>
                {i < N - 1 ? T('अगला कार्ड', 'Next card') : T('नतीजा देखें', 'See my result')} →
              </button>
            )}
          </div>
        </div>
        {board}
      </div>
    );
  } else {
    const pct = bench && bench.show ? bench.pct[String(score)] : undefined;
    body = (
      <div className="gg res">
        <div className="result">
          <div className="lab">{T('आपका नतीजा', 'YOUR RESULT')}</div>
          <div className="seal">
            <svg viewBox="0 0 100 100" aria-hidden="true"><path fill="#f9a116" stroke="#4a0f2e" strokeWidth="2" d={STAR} /></svg>
            <b>{T(band.bhi, band.ben)}</b>
          </div>
          <div className="score"><span id="SC" ref={scoreRef}>0</span><small>/100</small></div>
          <div className="m">{T(band.mhi, band.men)}</div>
          <div className="st">
            {correct} / {N} {T('सही', 'correct')} · 🔥 {T('सबसे लंबी स्ट्रीक', 'best streak')} {best}
            {pct !== undefined && pct > 0 && <> · {T('आप', 'better than')} {pct}% {T('खिलाड़ियों से आगे', 'of players')}</>}
          </div>
          <div className="lab" style={{ marginTop: 18 }}>{T('आगे क्या?', 'WHAT NEXT?')}</div>
          <div className="nxs">
            {D.next.map((n, k) => (
              <a
                key={k}
                className="nx"
                href={localize(n.href, lang)}
                onClick={() => NEXT_ACTION[n.href] && track('result_action', { tool_name: TOOL, action: NEXT_ACTION[n.href] })}
              >
                <i>{k + 1}</i>{T(n.hi, n.en)}
              </a>
            ))}
          </div>
          <button type="button" className="btn again" onClick={() => restart(true)}>↻ {T('फिर से खेलें', 'Play again')}</button>
        </div>
        <aside className="board">
          <div className="lab">{T('अपने जवाब देखें', 'REVIEW YOUR ANSWERS')}</div>
          <p style={{ fontSize: 14, fontWeight: 600, marginBottom: 10 }}>{T('किसी भी कार्ड पर टैप करें', 'Tap any card')}</p>
          {tiles(true)}
          <div className={'peek' + (peek !== null ? ' on' : '')} id="PK">
            {peek !== null && (
              <>
                <b>{peek + 1}. {T(D.cards[peek].hi, D.cards[peek].en)}</b>
                <span>{lab(D.cards[peek].ans)}</span> · {res[peek] ? T('आपने सही बताया', 'you got it') : T('आप चूक गए', 'you missed it')}
                <br />
                {T(D.cards[peek].whi, D.cards[peek].wen)}
              </>
            )}
          </div>
        </aside>
      </div>
    );
  }

  return (
    <div className="arena">
      <div className="wrap">
        <div id="G" aria-live="polite" ref={rootRef}>{body}</div>
        <noscript>
          <div className="wrap" style={{ padding: '20px 0' }}>
            <ol>
              {D.cards.map((c) => (
                <li key={c.id}>{T(c.hi, c.en)} · <b>{lab(c.ans)}</b>: {T(c.whi, c.wen)}</li>
              ))}
            </ol>
          </div>
        </noscript>
      </div>
    </div>
  );
}
