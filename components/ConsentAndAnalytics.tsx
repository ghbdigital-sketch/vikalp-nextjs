'use client';
/**
 * Cookie banner + "Cookie settings" panel, per the privacy policy draft v2 (Annexure B and C).
 * Categories: Essential (always on), Analytics, Advertising, Media.
 *
 * - Nothing non-essential loads until the visitor chooses. GTM loads only if Analytics or
 *   Advertising is allowed; Google Consent Mode v2 carries the exact choice to every tag.
 * - A `vk_consent` dataLayer event (consent_analytics / consent_ads / consent_media) lets GTM
 *   gate Meta Pixel and Google Ads tags on the Advertising choice.
 * - "Cookie settings" (footer, privacy policy) reopens the panel at any time.
 */
import { useEffect, useRef, useState } from 'react';
import { getConsent, setConsent, flush, track, onceHalfVisible, type ConsentChoice, type ToolName } from '@/lib/analytics';
import { localize, type Lang } from '@/lib/site';

const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID || '';
const GA4_ID = process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID || '';

const g = (b: boolean) => (b ? 'granted' : 'denied');
const consentState = (c: ConsentChoice) => ({
  analytics_storage: g(c.analytics),
  ad_storage: g(c.ads),
  ad_user_data: g(c.ads),
  ad_personalization: g(c.ads),
});

let loaded = false;
function applyConsent(c: ConsentChoice) {
  const w = window as any;
  w.dataLayer = w.dataLayer || [];
  w.gtag = w.gtag || function () { w.dataLayer.push(arguments); };

  if (loaded) w.gtag('consent', 'update', consentState(c));
  w.dataLayer.push({ event: 'vk_consent', consent_analytics: g(c.analytics), consent_ads: g(c.ads), consent_media: g(c.media) });

  if (!c.analytics) clearCookies(/^_ga/);
  if (!c.ads) clearCookies(/^(_fbp|_fbc|_gcl)/);
  if (loaded || (!c.analytics && !c.ads)) return;

  const hasHeadGtm = !!document.querySelector('script[src*="googletagmanager.com/gtm.js?id=GTM-PWBP66V3"]');
  if (!GTM_ID && !GA4_ID && !hasHeadGtm) return;

  loaded = true;
  w.gtag('consent', 'default', consentState(c));
  if (hasHeadGtm && (!GTM_ID || GTM_ID === 'GTM-PWBP66V3')) return;

  const s = document.createElement('script');
  s.async = true;
  if (GTM_ID) {
    w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    s.src = 'https://www.googletagmanager.com/gtm.js?id=' + encodeURIComponent(GTM_ID);
  } else {
    // Fallback without GTM: gtag.js, tool events forwarded as GA4 events
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA4_ID);
    w.gtag('js', new Date());
    w.gtag('config', GA4_ID);
    const push = w.dataLayer.push.bind(w.dataLayer);
    w.dataLayer.push = (ev: any) => {
      if (ev && typeof ev.event === 'string' && ev.tool_name) {
        const { event, ...p } = ev;
        w.gtag('event', event, p);
      }
      return push(ev);
    };
  }
  document.head.appendChild(s);
}

function clearCookies(re: RegExp) {
  const host = location.hostname.replace(/^www\./, '');
  document.cookie.split(';').forEach((c) => {
    const n = c.split('=')[0].trim();
    if (!re.test(n)) return;
    document.cookie = `${n}=; Max-Age=0; path=/`;
    [location.hostname, '.' + host].forEach((d) => (document.cookie = `${n}=; Max-Age=0; path=/; domain=${d}`));
  });
}

/* Copy: privacy policy draft v2, Annexure B and C (pending IDF approval) */
const COPY = {
  en: {
    title: 'Your privacy matters',
    body: (cs: React.ReactNode, pp: React.ReactNode) => (
      <>We use essential cookies to run this website. With your permission, we also use cookies to understand how the site is used, to measure our ads on Facebook, Instagram, Google and YouTube, and to play YouTube videos. You can change your choice any time from {cs} at the bottom of the page. Read our {pp}.</>
    ),
    cs: '"Cookie settings"', pp: 'Privacy Policy',
    acceptAll: 'Accept all', rejectAll: 'Reject all', manage: 'Manage preferences',
    panelTitle: 'Cookie settings',
    panelIntro: 'Choose which cookies we can use. Apart from essential cookies, all are off until you turn them on.',
    cats: [
      { k: 'essential', name: 'Essential', tag: 'Always on', d: 'Needed for the website to work, stay secure and remember your cookie choice. These cannot be turned off.' },
      { k: 'analytics', name: 'Analytics', d: 'Help us understand how people use the website, for example through Google Analytics. We look at this information in combined form.' },
      { k: 'ads', name: 'Advertising', d: 'Used by Meta Pixel and Google tag to measure our ads and show relevant messages on Facebook, Instagram, Google and YouTube.' },
      { k: 'media', name: 'Media', d: 'Needed to play YouTube videos on this website. If turned off, you will see a link to watch the video on YouTube instead.' },
    ],
    save: 'Save my choices', close: 'Close',
  },
  hi: {
    title: 'आपकी गोपनीयता हमारे लिए ज़रूरी है',
    body: (cs: React.ReactNode, pp: React.ReactNode) => (
      <>यह वेबसाइट चलाने के लिए हम आवश्यक कुकीज़ का उपयोग करते हैं। आपकी अनुमति से हम कुकीज़ का उपयोग यह समझने के लिए भी करते हैं कि वेबसाइट का उपयोग कैसे होता है, Facebook, Instagram, Google और YouTube पर अपने विज्ञापनों को मापने के लिए, और YouTube वीडियो चलाने के लिए। आप पेज के नीचे दिए {cs} से कभी भी अपनी पसंद बदल सकते हैं। हमारी {pp} पढ़ें।</>
    ),
    cs: '"कुकी सेटिंग्स"', pp: 'गोपनीयता नीति',
    acceptAll: 'सभी स्वीकार करें', rejectAll: 'सभी अस्वीकार करें', manage: 'अपनी पसंद चुनें',
    panelTitle: 'कुकी सेटिंग्स',
    panelIntro: 'चुनें कि हम किन कुकीज़ का उपयोग कर सकते हैं। आवश्यक कुकीज़ के अलावा, बाकी सभी तब तक बंद रहती हैं जब तक आप उन्हें चालू न करें।',
    cats: [
      { k: 'essential', name: 'आवश्यक', tag: 'हमेशा चालू', d: 'वेबसाइट के सही से चलने, सुरक्षित रहने और आपकी कुकी पसंद याद रखने के लिए ज़रूरी। इन्हें बंद नहीं किया जा सकता।' },
      { k: 'analytics', name: 'एनालिटिक्स', d: 'इनसे हमें समझ आता है कि लोग वेबसाइट का उपयोग कैसे करते हैं, जैसे Google Analytics के माध्यम से। हम यह जानकारी समग्र रूप में देखते हैं।' },
      { k: 'ads', name: 'विज्ञापन', d: 'Meta Pixel और Google tag द्वारा हमारे विज्ञापनों को मापने और Facebook, Instagram, Google और YouTube पर प्रासंगिक संदेश दिखाने के लिए।' },
      { k: 'media', name: 'मीडिया', d: 'इस वेबसाइट पर YouTube वीडियो चलाने के लिए ज़रूरी। बंद करने पर आपको वीडियो YouTube पर देखने का लिंक दिखेगा।' },
    ],
    save: 'मेरी पसंद सेव करें', close: 'बंद करें',
  },
};

const ALL: ConsentChoice = { analytics: true, ads: true, media: true };
const NONE: ConsentChoice = { analytics: false, ads: false, media: false };

export default function ConsentAndAnalytics({ lang }: { lang: Lang }) {
  const [view, setView] = useState<'none' | 'banner' | 'panel'>('none');
  const [draft, setDraft] = useState<ConsentChoice>(NONE);
  const panelRef = useRef<HTMLDivElement>(null);
  const firstVisit = useRef(false);

  useEffect(() => {
    window.vkConsent = getConsent;
    const c = getConsent();
    if (c) { applyConsent(c); if (c.analytics) flush(); }
    else { firstVisit.current = true; setView('banner'); }

    const onClick = (e: MouseEvent) => {
      const t = e.target as Element;
      if (t.closest('[data-consent-open], a[href="#cookie-settings"]')) {
        e.preventDefault();
        setDraft(getConsent() || NONE);
        setView('panel');
        return;
      }
      const tel = t.closest('a[href^="tel:"]');
      const tool = window.__vkResultTool as ToolName | null | undefined;
      if (tel && tool) track('result_action', { tool_name: tool, action: 'helpline_tap' });
    };
    document.addEventListener('click', onClick);

    // tool entry points placed in page content, e.g. the home page game strip
    const stops: Array<() => void> = [];
    document.querySelectorAll<HTMLElement>('[data-track-view]').forEach((el) => {
      stops.push(onceHalfVisible(el, () =>
        track('tool_view', { tool_name: el.dataset.trackView as ToolName, placement: el.dataset.placement || 'page' })));
    });
    // Phase II SOW: "how many users have spent more than 30 or 60 seconds on a particular page".
    // Counts visible time only (pauses when the tab is hidden), once per page view.
    let seen = 0, last = Date.now(), fired30 = false, fired60 = false;
    const tick = () => {
      const now = Date.now();
      if (document.visibilityState === 'visible') seen += now - last;
      last = now;
      if (!fired30 && seen >= 30e3) { fired30 = true; track('page_engaged_30s', { page_path: location.pathname }); }
      if (!fired60 && seen >= 60e3) { fired60 = true; track('page_engaged_60s', { page_path: location.pathname }); clearInterval(timer); }
    };
    const timer = window.setInterval(tick, 1000);
    const onVis = () => { last = Date.now(); };
    document.addEventListener('visibilitychange', onVis);
    stops.push(() => { clearInterval(timer); document.removeEventListener('visibilitychange', onVis); });

    if (location.hash === '#cookie-settings') { setDraft(getConsent() || NONE); setView('panel'); }
    return () => { document.removeEventListener('click', onClick); stops.forEach((s) => s()); };
  }, []);

  useEffect(() => {
    if (view !== 'panel') return;
    panelRef.current?.querySelector<HTMLElement>('input:not([disabled]), button')?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);

  function decide(c: ConsentChoice) {
    setConsent(c);
    applyConsent(c);
    firstVisit.current = false;
    setView('none');
  }
  function close() { setView(firstVisit.current ? 'banner' : 'none'); }

  if (view === 'none') return null;
  const C = COPY[lang];
  const ppHref = localize('/privacy-policy', lang);

  if (view === 'banner') {
    return (
      <div className="ckb" role="region" aria-labelledby="ckb-h" lang={lang}>
        <h2 id="ckb-h">{C.title}</h2>
        <p>
          {C.body(
            <a href="#cookie-settings" onClick={(e) => { e.preventDefault(); setDraft(NONE); setView('panel'); }}>{C.cs}</a>,
            <a href={ppHref}>{C.pp}</a>
          )}
        </p>
        <div className="ckr">
          <button type="button" className="btn" onClick={() => decide(ALL)}>{C.acceptAll}</button>
          <button type="button" className="btn ghost" onClick={() => decide(NONE)}>{C.rejectAll}</button>
          <button type="button" className="btn ghost link" onClick={() => { setDraft(NONE); setView('panel'); }}>{C.manage}</button>
        </div>
      </div>
    );
  }

  return (
    <div className="ckm" onClick={(e) => e.target === e.currentTarget && close()}>
      <div className="ckp" role="dialog" aria-modal="true" aria-labelledby="ckp-h" lang={lang} ref={panelRef}>
        <button type="button" className="ckx" aria-label={C.close} onClick={close}>×</button>
        <h2 id="ckp-h">{C.panelTitle}</h2>
        <p className="cki">{C.panelIntro}</p>
        <ul>
          {C.cats.map((c) => {
            const fixed = c.k === 'essential';
            const on = fixed || draft[c.k as keyof ConsentChoice];
            return (
              <li key={c.k}>
                <label className="cksw">
                  <span className="ckt">
                    <b>{c.name}</b>
                    {'tag' in c && c.tag ? <em>{c.tag}</em> : null}
                  </span>
                  <input
                    type="checkbox"
                    role="switch"
                    checked={on}
                    disabled={fixed}
                    aria-checked={on}
                    onChange={(e) => setDraft({ ...draft, [c.k]: e.target.checked })}
                  />
                  <span className="cks" aria-hidden="true"></span>
                </label>
                <p>{c.d}</p>
              </li>
            );
          })}
        </ul>
        <div className="ckr">
          <button type="button" className="btn dark" onClick={() => decide(draft)}>{C.save}</button>
          <button type="button" className="btn" onClick={() => decide(ALL)}>{C.acceptAll}</button>
          <button type="button" className="btn ghost" onClick={() => decide(NONE)}>{C.rejectAll}</button>
        </div>
        <p className="ckl"><a href={ppHref}>{C.pp}</a></p>
      </div>
    </div>
  );
}
