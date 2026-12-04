import { PAGES } from '@/lib/content';
import { readDocSync, listPostIdsSync } from '@/lib/cms/store';
import type { PageEdits, Post } from '@/lib/cms/model';
import { currentUser, can } from '@/lib/session';

const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const strip = (t: string) => t.replace(/\s*\|\s*Vikalp$/, '');

function Status({ d, post }: { d: { published: any; draft: any; publishedAt?: string; publishedBy?: string; draftBy?: string; draftAt?: string }; post?: boolean }) {
  const n = d.published && !post ? Object.keys(d.published.blocks || {}).length + Object.keys(d.published.links || {}).length + (d.published.faqAdded?.length || 0) + (d.published.hidden?.length || 0) + (d.published.meta?.title || d.published.meta?.description ? 1 : 0) : 0;
  return (
    <>
      {post
        ? <span className={'pill ' + (d.published ? 'live' : '')}>{d.published ? 'Live · ' + fmt(d.publishedAt) : 'Not live'}</span>
        : d.published ? <span className="pill live">{n} edit{n === 1 ? '' : 's'} live · {fmt(d.publishedAt)}</span> : <span className="pill">Original</span>}
      {d.draft && <span className="pill draft">Draft by {d.draftBy} · {fmt(d.draftAt)}</span>}
    </>
  );
}

export default async function ContentHome() {
  const u = await currentUser();
  const groups: [string, (r: string) => boolean][] = [
    ['Main pages', (r) => ['/', '/pehle-bachche-mein-deri', '/bachchon-mein-antar', '/bachchon-mein-antar/delivery-ke-baad', '/saath-milkar-faisla'].includes(r)],
    ['Methods', (r) => r.startsWith('/garbhnirodh-ke-saadhan')],
    ['Help, myths and FAQs', (r) => ['/sach-aur-mithak', '/sawal-jawab', '/sakhi-helpline', '/privacy-policy', '/saadhan-tulna', '/sach-ya-suni-sunayi'].includes(r)],
    ['Articles (built-in)', (r) => r.startsWith('/blog')],
  ];
  const posts = listPostIdsSync().map((s) => ({ slug: s, d: readDocSync<Post>('post:' + s) }))
    .sort((a, b) => ((b.d.draft ?? b.d.published)?.date || '').localeCompare((a.d.draft ?? a.d.published)?.date || ''));
  const game = readDocSync('game'), compare = readDocSync('compare');
  const waiting = PAGES.filter((p) => readDocSync('page:' + p.key).draft).length + posts.filter((p) => p.d.draft).length + (game.draft ? 1 : 0) + (compare.draft ? 1 : 0);

  return (
    <div className="pg">
      <h1>Content</h1>
      <p className="sub">
        Edit any page in Hindi and English, write new articles, and update the two tools. Changes are saved as a draft first;
        {can(u, 'publisher') ? ' you can preview and publish them.' : ' a publisher reviews and publishes them.'}
      </p>
      {waiting > 0 && <div className="flag">{waiting} draft{waiting > 1 ? 's' : ''} waiting to be published</div>}

      <section className="card">
        <div className="row-h">
          <h2>New articles</h2>
          <a className="b dark" href="/admin/content/article/new">+ New article</a>
        </div>
        {posts.length ? (
          <table className="list">
            <thead><tr><th>Article</th><th>Address</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {posts.map(({ slug, d }) => {
                const p = d.draft ?? d.published;
                return (
                  <tr key={slug}>
                    <td><b>{p?.title.hi}</b><br /><small>{p?.title.en}</small></td>
                    <td><code>/blog/{slug}</code></td>
                    <td><Status d={d} post /></td>
                    <td className="n"><a className="b sm" href={'/admin/content/article/' + slug}>Edit</a>{d.published && <> <a className="b ghost sm" href={'/blog/' + slug} target="_blank">View ↗</a></>}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : <p className="note">No articles yet. New articles appear at the top of the नए लेख (Articles) page and in the sitemap once published.</p>}
      </section>

      <section className="card" style={{ marginTop: 20 }}>
        <h2>Interactive tools</h2>
        <table className="list">
          <tbody>
            <tr><td><b>सच या सुनी-सुनाई? · Myth game</b><br /><small>12 cards, result messages, introduction</small></td><td><Status d={game} /></td><td className="n"><a className="b sm" href="/admin/content/game">Edit</a></td></tr>
            <tr><td><b>साधनों की तुलना · Comparison tool</b><br /><small>Method details, filters, row labels</small></td><td><Status d={compare} /></td><td className="n"><a className="b sm" href="/admin/content/compare">Edit</a></td></tr>
          </tbody>
        </table>
      </section>

      {groups.map(([g, f]) => (
        <section className="card" style={{ marginTop: 20 }} key={g}>
          <h2>{g}</h2>
          <table className="list">
            <thead><tr><th>Page</th><th>Address</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {PAGES.filter((p) => f(p.route)).map((p) => (
                <tr key={p.key}>
                  <td><b>{strip(p.title.hi)}</b><br /><small>{strip(p.title.en)}</small></td>
                  <td><code>{p.route}</code></td>
                  <td><Status d={readDocSync<PageEdits>('page:' + p.key)} /></td>
                  <td className="n"><a className="b sm" href={'/admin/content/page/' + p.key}>Edit</a> <a className="b ghost sm" href={p.route} target="_blank">View ↗</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
      <p className="note" style={{ marginTop: 16 }}>Header menu and footer labels are part of the site code (lib/nav.ts) and are changed by the developer.</p>
    </div>
  );
}
