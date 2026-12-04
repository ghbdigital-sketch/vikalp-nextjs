import Script from 'next/script';
import type { ReactNode } from 'react';
import { Header, HelpBox, Footer, T } from './Chrome';
import ConsentAndAnalytics from './ConsentAndAnalytics';
import GameTool from './tools/GameTool';
import CompareTool from './tools/CompareTool';
import { pageHtml, pageJsonLd, postBodyHtml, postLd, type PageEntry } from '@/lib/content';
import { getGameData, getCompareData, type Mode, type Post } from '@/lib/cms/model';
import type { Lang } from '@/lib/site';

/** Runs before first paint: theme, page classes (same job as the prototype's inline script) */
function boot(bodyClass: string, no: string, lang: Lang) {
  const cls = JSON.stringify([bodyClass, lang === 'en' ? 'L-en' : ''].join(' ').trim());
  return `document.documentElement.classList.add('js');(function(){var b=document.body,c=${cls};if(c)b.className=(b.className+' '+c).trim();b.dataset.page=${JSON.stringify(no)};try{if(localStorage.getItem('vk-theme')==='dark')b.classList.add('dark')}catch(e){}})()`;
}

const json = (v: unknown) => JSON.stringify(v).replace(/</g, '\\u003c');

/** shown only to signed-in editors who opened a preview */
function PreviewBar({ route }: { route: string }) {
  return (
    <div className="pvbar" role="status">
      <b>Preview</b> unpublished changes are shown. Visitors still see the live version.
      <a href={'/api/admin/preview/exit?path=' + encodeURIComponent(route)}>Exit preview</a>
      <a href="/admin/content">Back to admin</a>
    </div>
  );
}

export function Shell({ lang, route, bodyClass = '', no = '', help = true, jsonLd, preview = false, children }: {
  lang: Lang; route: string; bodyClass?: string; no?: string; help?: boolean; jsonLd?: unknown; preview?: boolean; children: ReactNode;
}) {
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: boot(bodyClass, no, lang) }} />
      {preview && <PreviewBar route={route} />}
      <a className="skip" href="#main"><T lang={lang} v={{ hi: 'मुख्य सामग्री पर जाएँ', en: 'Skip to content' }} /></a>
      <Header lang={lang} route={route} />
      {children}
      {help && <HelpBox lang={lang} />}
      <div className="flash" id="FL"></div>
      <Footer lang={lang} />
      <ConsentAndAnalytics lang={lang} />
      {jsonLd ? <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json(jsonLd) }} /> : null}
      <Script src="/assets/js/vikalp.js" strategy="afterInteractive" />
    </>
  );
}

export default function SitePage({ page, lang, mode = 'live' }: { page: PageEntry; lang: Lang; mode?: Mode }) {
  const html = pageHtml(page, lang, mode);
  return (
    <Shell lang={lang} route={page.route} bodyClass={page.bodyClass} no={page.no} help={page.tool !== 'game'} jsonLd={pageJsonLd(page, lang, mode)} preview={mode === 'preview'}>
      {page.tool ? (
        <main id="main">
          {html && <div style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: html }} />}
          {page.tool === 'game' ? <GameTool lang={lang} data={getGameData(mode)} /> : <CompareTool lang={lang} data={getCompareData(mode)} />}
        </main>
      ) : (
        <main id="main" dangerouslySetInnerHTML={{ __html: html }} />
      )}
    </Shell>
  );
}

export function PostPage({ post, lang, mode = 'live' }: { post: Post; lang: Lang; mode?: Mode }) {
  return (
    <Shell lang={lang} route={'/blog/' + post.slug} no={'post-' + post.slug} jsonLd={postLd(post, lang)} preview={mode === 'preview'}>
      <main id="main" dangerouslySetInnerHTML={{ __html: postBodyHtml(post, lang) }} />
    </Shell>
  );
}
