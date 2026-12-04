export type Lang = 'hi' | 'en';
export type Bi = { hi: string; en: string };

export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000').replace(/\/$/, '');
export const HELPLINE = { tel: '18002025862', display: '1800 202 5862' };

/** '/x' (Hindi route) -> '/en/x' for English; leaves assets, api, anchors and external links alone */
export function localize(href: string, lang: Lang): string {
  if (lang === 'hi' || !href.startsWith('/') || href.startsWith('//')) return href;
  if (/^\/(assets|api|admin|en)(\/|$|\?|#)/.test(href)) return href;
  if (href === '/') return '/en';
  if (href.startsWith('/?') || href.startsWith('/#')) return '/en' + href.slice(1);
  return '/en' + href;
}

/** The same page in the other language */
export function alternate(route: string, lang: Lang): string {
  return lang === 'hi' ? localize(route, 'en') : route;
}

export const t = (lang: Lang, v: Bi) => (lang === 'en' ? v.en : v.hi);
