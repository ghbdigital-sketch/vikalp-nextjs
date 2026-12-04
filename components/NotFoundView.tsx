import { Shell } from './SitePage';
import { localize, type Lang } from '@/lib/site';

export default function NotFoundView({ lang }: { lang: Lang }) {
  const T = (h: string, e: string) => (lang === 'en' ? e : h);
  return (
    <Shell lang={lang} route="/404" no="404">
      <main id="main">
        <div className="wrap" style={{ padding: '64px var(--pad)', minHeight: '40vh' }}>
          <div className="kick">404</div>
          <h1 className="ph1">{T('यह पेज नहीं मिला', 'Page not found')}</h1>
          <p style={{ margin: '12px 0 24px' }}>
            {T('हो सकता है लिंक बदल गया हो। मुख्य पेज से शुरू करें या सखी हेल्पलाइन पर बात करें।', 'The link may have changed. Start from the home page, or talk to the Sakhi Helpline.')}
          </p>
          <a className="btn" href={localize('/', lang)}>{T('मुख्य पेज', 'Home page')} →</a>
        </div>
      </main>
    </Shell>
  );
}
