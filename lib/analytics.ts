'use client';
/**
 * Tool analytics (spec: "Analytics for the two interactive tools", D'Curators, 7 Nov 2026).
 *
 * - Events go to window.dataLayer, where Google Tag Manager picks them up and sends
 *   them to GA4 (see analytics/README.md and analytics/gtm-container.json).
 * - No personal data: only the tool, the step and the choice made.
 * - Nothing leaves the browser until the visitor allows the Analytics category.
 *   Events raised before a choice is made are held in memory and sent if Analytics is
 *   allowed, or discarded otherwise, so the funnels stay consistent (a visitor who
 *   accepts half-way through a tool still has their tool_view counted).
 */

export type ToolName = 'compare_tool' | 'myth_game';
/** Cookie categories from the privacy policy draft (Annexure C). Essential is always on. */
export type ConsentChoice = { analytics: boolean; ads: boolean; media: boolean };

type Params = Record<string, string | number | boolean>;

const CONSENT_KEY = 'vk-consent';
const CONSENT_VERSION = 2; // bump when the categories or the policy change materially -> visitors are asked again
let pending: Array<Record<string, unknown>> = [];

declare global {
  interface Window {
    dataLayer?: unknown[];
    gtag?: (...a: unknown[]) => void;
    __vkResultTool?: ToolName | null;
    vkConsent?: () => ConsentChoice | null;
  }
}

/** null = visitor has not chosen yet */
export function getConsent(): ConsentChoice | null {
  try {
    const v = JSON.parse(localStorage.getItem(CONSENT_KEY) || 'null');
    if (v && v.v === CONSENT_VERSION) return { analytics: !!v.analytics, ads: !!v.ads, media: !!v.media };
  } catch {}
  return null;
}

export function setConsent(c: ConsentChoice) {
  try {
    localStorage.setItem(CONSENT_KEY, JSON.stringify({ v: CONSENT_VERSION, ...c, at: new Date().toISOString() }));
  } catch {}
  window.dispatchEvent(new CustomEvent('vk-consent', { detail: c }));
  if (c.analytics) flush();
  else pending = [];
}

function push(ev: Record<string, unknown>) {
  window.dataLayer = window.dataLayer || [];
  window.dataLayer.push(ev);
}

/** called once analytics consent is known to be granted */
export function flush() {
  const q = pending;
  pending = [];
  q.forEach(push);
}

/** Tool events need the Analytics category */
export function track(event: string, params: Params) {
  if (typeof window === 'undefined') return;
  const ev = { event, ...params };
  const c = getConsent();
  if (c?.analytics) push(ev);
  else if (c === null && pending.length < 200) pending.push(ev);
  if (process.env.NODE_ENV !== 'production') console.debug('[vikalp analytics]', c ? (c.analytics ? 'sent' : 'dropped') : 'held', ev);
}

/** While a tool's result screen is showing, helpline taps count as result_action: helpline_tap */
export function setResultTool(tool: ToolName | null) {
  if (typeof window !== 'undefined') window.__vkResultTool = tool;
}

/** Fire `cb` once when `el` is at least half visible */
export function onceHalfVisible(el: Element, cb: () => void) {
  if (!('IntersectionObserver' in window)) { cb(); return () => {}; }
  const io = new IntersectionObserver(
    (es) => es.forEach((e) => { if (e.isIntersecting) { io.disconnect(); cb(); } }),
    { threshold: 0.5 }
  );
  io.observe(el);
  return () => io.disconnect();
}

/** Prototype filter keys -> values named in the analytics spec */
export const FILTER_NAMES: Record<string, string> = {
  all: 'all',
  sti: 'sti_protection',
  hormonal: 'hormonal',
  nonHormonal: 'non_hormonal',
  regular: 'regular_use',
  duringSex: 'at_time_of_sex',
  female: 'used_by_women',
  male: 'used_by_men',
};
