import type { ReactNode } from 'react';
import { localize, HELPLINE, type Lang, type Bi } from '@/lib/site';
import { METHODS, GUIDES, L, MOBILE, FOOTER_COLS, isSection, type Link } from '@/lib/nav';

/** One-language text span, same markup the approved design uses */
export function T({ lang, v, children }: { lang: Lang; v?: Bi; children?: ReactNode }) {
  return (
    <span className={lang} lang={lang}>
      {v ? (lang === 'en' ? v.en : v.hi) : children}
    </span>
  );
}

const Label = ({ lang, l }: { lang: Lang; l: Link }) =>
  l.nowrap ? (
    <T lang={lang}>
      <span className="nw">{lang === 'en' ? l.label.en : l.label.hi}</span>
    </T>
  ) : (
    <T lang={lang} v={l.label} />
  );

export const Phone = () => (
  <svg className="ph" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M6.6 10.8a15.2 15.2 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z" />
  </svg>
);

export function Header({ lang, route }: { lang: Lang; route: string }) {
  const h = (href: string) => localize(href, lang);
  const dl = (href: string) => 'dl' + (isSection(route, href) ? ' cur' : '');
  const sub = (href: string) => (route === href ? ' cur' : '');
  const hiHref = route;
  const enHref = localize(route, 'en');
  return (
    <header>
      <div className="wrap hd">
        <a href={h('/')} aria-label="Vikalp home">
          <img src="/assets/img/vikalp-logo.png" alt="Vikalp" width={97} height={30} />
        </a>
        <span className="sp"></span>
        <nav className="dnav" aria-label="Main">
          <div className="dn">
            <a href={h('/')} className={dl('/')}><T lang={lang} v={L.home.label} /></a>
          </div>
          <div className="dn">
            <a href={h(L.first.href)} className={dl(L.first.href)}><T lang={lang} v={L.first.label} /></a>
          </div>
          <div className="dn has">
            <a href={h(L.second.href)} className={dl(L.second.href)} aria-haspopup="true">
              <T lang={lang} v={L.second.label} /> ▾
            </a>
            <div className="dd2" style={{ width: 260, gridTemplateColumns: '1fr' }}>
              <div>
                {[L.second, L.delivery].map((l) => (
                  <a key={l.href} href={h(l.href)} className={sub(l.href)}><Label lang={lang} l={l} /></a>
                ))}
              </div>
            </div>
          </div>
          <div className="dn has">
            <a href={h(L.methods.href)} className={dl(L.methods.href)} aria-haspopup="true">
              <T lang={lang} v={L.methods.label} /> ▾
            </a>
            <div className="dd2">
              <div>
                <b><T lang={lang} v={{ hi: 'साधन', en: 'METHODS' }} /></b>
                {METHODS.map((l) => (
                  <a key={l.href} href={h(l.href)} className={sub(l.href)}><Label lang={lang} l={l} /></a>
                ))}
              </div>
              <div>
                <b><T lang={lang} v={{ hi: 'उपयोगी जानकारी', en: 'GUIDES' }} /></b>
                {GUIDES.map((l) => (
                  <a key={l.href} href={h(l.href)} className={sub(l.href)}><Label lang={lang} l={l} /></a>
                ))}
              </div>
              <a className="all" href={h(L.methods.href)}>
                <T lang={lang} v={{ hi: 'सभी साधन एक नज़र में →', en: 'All methods at a glance →' }} />
              </a>
            </div>
          </div>
          {[L.compare, L.game, L.blog].map((l) => (
            <div className="dn" key={l.href}>
              <a href={h(l.href)} className={dl(l.href)}><T lang={lang} v={l.label} /></a>
            </div>
          ))}
        </nav>
        <div className="lg" role="group" aria-label="Language">
          {lang === 'hi' ? (
            <>
              <a href={hiHref} hrefLang="hi" className="on" lang="hi" aria-current="true">हिं</a>
              <a href={enHref} hrefLang="en" lang="en" data-lang-switch="en">EN</a>
            </>
          ) : (
            <>
              <a href={hiHref} hrefLang="hi" lang="hi" data-lang-switch="hi">हिं</a>
              <a href={enHref} hrefLang="en" className="on" lang="en" aria-current="true">EN</a>
            </>
          )}
        </div>
        <button className="thm" type="button" data-theme-toggle aria-label="Dark or light theme">
          <svg className="moon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7z" /></svg>
          <svg className="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2" fill="currentColor" /><path d="M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8" /></svg>
        </button>
        <a href={'tel:' + HELPLINE.tel} className="callb">
          <Phone />
          <span><T lang={lang} v={{ hi: 'सखी से बात करें', en: 'Call Sakhi' }} /></span> <b>{HELPLINE.display}</b>
        </a>
        <button className="burger" type="button" data-menu aria-label="Menu" aria-expanded="false" aria-controls="MENU">≡</button>
      </div>
      <nav className="menu" id="MENU" aria-label="Menu">
        {MOBILE.map((l, i) => (
          <a key={l.href + i} href={h(l.href)} className={'nl' + (isSection(route, l.href) ? ' cur' : '')}>
            <i>{String(i + 1).padStart(2, '0')}</i>
            <T lang={lang} v={l.label} />
          </a>
        ))}
        <div className="mdd">
          <div>
            <b><T lang={lang} v={{ hi: 'साधन', en: 'METHODS' }} /></b>
            {METHODS.map((l) => (
              <a key={l.href} href={h(l.href)} className={sub(l.href)}><Label lang={lang} l={l} /></a>
            ))}
          </div>
          <div>
            <b><T lang={lang} v={{ hi: 'उपयोगी जानकारी', en: 'GUIDES' }} /></b>
            {GUIDES.map((l) => (
              <a key={l.href} href={h(l.href)} className={sub(l.href)}><Label lang={lang} l={l} /></a>
            ))}
          </div>
          <div className="all">
            {[L.myths, L.faq, L.couples, L.helpline].map((l) => (
              <a key={l.href} href={h(l.href)}><T lang={lang} v={l.label} /></a>
            ))}
          </div>
        </div>
      </nav>
    </header>
  );
}

export function HelpBox({ lang }: { lang: Lang }) {
  return (
    <div className="help">
      <div className="wrap hl">
        <img src="/assets/img/sakhi-avatar.webp" alt="" width={120} height={120} />
        <div>
          <div className="lab"><T lang={lang} v={{ hi: 'सखी हेल्पलाइन', en: 'Sakhi Helpline' }} /></div>
          <div className="nrow">
            <a href={'tel:' + HELPLINE.tel} className="n">{HELPLINE.display}</a>
            <span className="tf"><T lang={lang} v={{ hi: 'टोल-फ़्री', en: 'Toll-free' }} /></span>
          </div>
          <small><T lang={lang} v={{ hi: 'सुबह 8 से रात 8 बजे तक, सातों दिन', en: '8 am to 8 pm, all seven days' }} /></small>
          <br />
          <span className="pill"><T lang={lang} v={{ hi: 'मुफ़्त · गोपनीय · भरोसेमंद', en: 'Free · Confidential · Trusted' }} /></span>
        </div>
        <a href={'tel:' + HELPLINE.tel} className="btn dark">
          <Phone />
          <T lang={lang} v={{ hi: 'अभी कॉल करें', en: 'Call now' }} />
        </a>
      </div>
    </div>
  );
}

export function Footer({ lang }: { lang: Lang }) {
  const h = (href: string) => localize(href, lang);
  return (
    <>
      <footer>
        <div className="wrap">
          <a href={h('/')}>
            <img src="/assets/img/vikalp-logo.png" alt="Vikalp" width={90} height={28} />
          </a>
          <div className="fcols">
            {FOOTER_COLS.map((c, i) => (
              <div key={i}>
                <b><T lang={lang} v={c.head} /></b>
                {c.links.map((l) => (
                  <a key={l.href} href={h(l.href)}><Label lang={lang} l={l} /></a>
                ))}
                {i === FOOTER_COLS.length - 1 && (
                  <a href="#cookie-settings" data-consent-open>
                    <T lang={lang} v={{ hi: 'कुकी सेटिंग्स', en: 'Cookie settings' }} />
                  </a>
                )}
              </div>
            ))}
          </div>
          <p><T lang={lang} v={{ hi: 'अधिक जानकारी के लिए अपनी आशा कार्यकर्ता से भी संपर्क करें।', en: 'You can also ask your ASHA worker for more information.' }} /></p>
          <p><T lang={lang} v={{ hi: 'विकल्प परियोजना, आईपास डेवलपमेंट फाउंडेशन के सहयोग से मध्यप्रदेश और राजस्थान में', en: 'The Vikalp project, supported by Ipas Development Foundation in Madhya Pradesh and Rajasthan' }} /></p>
        </div>
      </footer>
      <div className="sticky">
        <a href={'tel:' + HELPLINE.tel}>
          <Phone />
          <T lang={lang} v={{ hi: 'सखी से बात करें', en: 'Call Sakhi' }} /> <b>{HELPLINE.display}</b>{' '}
          <small><T lang={lang} v={{ hi: 'फ्री', en: 'FREE' }} /></small>
        </a>
      </div>
    </>
  );
}
