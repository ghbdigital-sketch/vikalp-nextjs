'use client';
import { useEffect, useState } from 'react';
import { api, leaveTo, RichField, BiText, DocBar, Msg, useDocActions, useUnsavedGuard, canPublish, type Bi, type DocState, type Role } from '../../../ui';

type Post = {
  slug: string; category: string; title: Bi; metaTitle: Bi; metaDescription: Bi; shortAnswer: Bi;
  sections: { heading: Bi; body: Bi }[]; faqs: { q: Bi; a: Bi }[]; next: { label: Bi; href: string }[];
  reviewer: Bi; image?: string; date: string;
};
const E: Bi = { hi: '', en: '' };
const blank = (): Post => ({
  slug: '', category: 'm', title: { ...E }, metaTitle: { ...E }, metaDescription: { ...E }, shortAnswer: { ...E },
  sections: [{ heading: { ...E }, body: { ...E } }], faqs: [], next: [], reviewer: { ...E }, date: new Date().toISOString().slice(0, 10),
});
const CATS = [['first', 'पहला बच्चा · First baby'], ['second', 'बच्चों में अंतर · Next baby'], ['m', 'साधन · Methods'], ['myth', 'मिथक · Myths']];
const slugify = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9\s-]/g, '').trim().replace(/[\s-]+/g, '-').slice(0, 80).replace(/-$/, '');

function move<T>(arr: T[], i: number, d: number) { const a = [...arr]; const j = i + d; if (j < 0 || j >= a.length) return a; [a[i], a[j]] = [a[j], a[i]]; return a; }

export default function ArticleEditor({ slug, role, internal }: { slug: string | null; role: Role; internal: { href: string; label: string }[] }) {
  const [post, setPost] = useState<Post>(blank());
  const [state, setState] = useState<DocState | null>(null);
  const [saved, setSaved] = useState(JSON.stringify(blank()));
  const [newSlug, setNewSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [loadErr, setLoadErr] = useState('');
  const [upMsg, setUpMsg] = useState('');

  useEffect(() => {
    if (!slug) return;
    api<{ state: DocState }>('/api/admin/cms/post?slug=' + slug).then((d) => {
      setState(d.state);
      const p = { ...blank(), ...(d.state.draft ?? d.state.published) };
      setPost(p); setSaved(JSON.stringify(p));
    }).catch((e) => setLoadErr(e.message));
  }, [slug]);

  const dirty = JSON.stringify(post) !== saved;
  useUnsavedGuard(dirty);
  const { busy, msg, run, setMsg } = useDocActions('/api/admin/cms/post', { slug }, post, setState, (a, s) => {
    if (a === 'saveDraft' || a === 'publish') setSaved(JSON.stringify(post));
    if (a === 'discard' || a === 'revert') { const p = { ...blank(), ...(s.draft ?? s.published) }; setPost(p); setSaved(JSON.stringify(p)); }
  });

  async function create() {
    try {
      const s = newSlug || slugify(post.title.en);
      await api('/api/admin/cms/post', { action: 'create', slug: s, data: post });
      leaveTo('/admin/content/article/' + s + '?created=1');
    } catch (e) { setMsg({ err: (e as Error).message }); }
  }
  async function del() {
    if (!confirm('Delete this article permanently? It will disappear from the site and cannot be restored.')) return;
    try { await api('/api/admin/cms/post', { action: 'delete', slug }); leaveTo('/admin'); } catch (e) { setMsg({ err: (e as Error).message }); }
  }
  async function upload(f: File) {
    setUpMsg('Uploading…');
    const fd = new FormData(); fd.append('file', f);
    const r = await fetch('/api/admin/upload', { method: 'POST', body: fd });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { setUpMsg(d.error || 'Upload failed'); return; }
    setPost({ ...post, image: d.url }); setUpMsg('');
  }

  if (loadErr) return <div className="pg"><div className="err">{loadErr}</div></div>;
  if (slug && !state) return <div className="pg">Loading…</div>;
  const set = (p: Partial<Post>) => setPost({ ...post, ...p });
  const created = typeof window !== 'undefined' && location.search.includes('created=1');

  return (
    <div className="pg narrow">
      <p className="crumbs"><a href="/admin">Content</a> › {slug ? 'Edit article' : 'New article'}</p>
      <h1>{post.title.hi || post.title.en || 'New article'}</h1>
      {slug && <p className="sub"><code>/blog/{slug}</code>{state?.published && <> · <a href={'/blog/' + slug} target="_blank" rel="noopener">View live ↗</a></>}</p>}
      {created && !msg.ok && !msg.err && <div className="okm">Article created as a draft. Fill in the content, save, preview, then publish.</div>}

      {slug ? (
        <DocBar state={state} role={role} dirty={dirty} busy={busy} onAction={run} isPost
          previews={[{ label: 'Preview Hindi', path: '/blog/' + slug }, { label: 'Preview English', path: '/en/blog/' + slug }]}
          extra={canPublish(role) ? <>
            {state?.published && <button className="b ghost" disabled={busy} onClick={() => confirm('Take this article off the site? It stays here as a draft.') && run('unpublish')}>Unpublish</button>}
            <button className="b ghost danger" disabled={busy} onClick={del}>Delete</button>
          </> : null} />
      ) : (
        <div className="docbar">
          <div className="bar" style={{ margin: 0 }}>
            <label>Web address (from the English title)
              <span className="slug">/blog/<input value={slugTouched ? newSlug : slugify(post.title.en)} onChange={(e) => { setSlugTouched(true); setNewSlug(slugify(e.target.value)); }} placeholder="copper-t-ke-fayde" /></span>
            </label>
            <button className="b dark" onClick={create}>Create draft</button>
          </div>
          <p className="note">The web address cannot be changed after the article is created. Short, Hinglish keywords work best for search, e.g. <code>copper-t-ke-fayde</code>.</p>
        </div>
      )}
      <Msg m={msg} />

      <section className="card">
        <h2>Basics</h2>
        <BiText label="Article title (H1)" max={160} value={post.title} onChange={(v) => set({ title: v })} />
        <div className="pair">
          <label>Category (filter on the Articles page)
            <select value={post.category} onChange={(e) => set({ category: e.target.value })}>{CATS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
          </label>
          <label>Date<input type="date" value={post.date} onChange={(e) => set({ date: e.target.value })} /></label>
        </div>
        <BiText label="Medically reviewed by (shown under the title; builds trust and E-E-A-T)" max={120} value={post.reviewer} onChange={(v) => set({ reviewer: v })} />
        <div className="imgrow">
          <div>
            <b>Top image</b>
            <p className="note">Optional. JPG, PNG or WebP, under 2 MB, about 1200 × 950 px. Without an image, the standard article illustration is used.</p>
            <input type="file" accept="image/jpeg,image/png,image/webp" onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
            {upMsg && <p className="note">{upMsg}</p>}
            {post.image && <button className="lnk" onClick={() => set({ image: undefined })}>remove image</button>}
          </div>
          {post.image && <img src={post.image} alt="" />}
        </div>
      </section>

      <section className="card">
        <h2>Short answer</h2>
        <p className="note">The answer in two or three sentences. It appears in the box at the top, and Google often quotes it.</p>
        <div className="pair">
          <RichField lang="hi" label="छोटा जवाब" value={post.shortAnswer.hi} onChange={(v) => set({ shortAnswer: { ...post.shortAnswer, hi: v } })} />
          <RichField lang="en" label="Short answer" value={post.shortAnswer.en} onChange={(v) => set({ shortAnswer: { ...post.shortAnswer, en: v } })} />
        </div>
      </section>

      <section className="card">
        <h2>Sections</h2>
        <p className="note">Each section gets a heading and appears in the "On this page" list. Use • List for bullet points and H3 for a small heading inside a section.</p>
        {post.sections.map((s, i) => (
          <div className="rep" key={i}>
            <div className="row-h"><b>Section {i + 1}</b><span>
              <button className="lnk" disabled={i === 0} onClick={() => set({ sections: move(post.sections, i, -1) })}>↑</button>
              <button className="lnk" disabled={i === post.sections.length - 1} onClick={() => set({ sections: move(post.sections, i, 1) })}>↓</button>
              <button className="lnk" onClick={() => confirm('Remove this section?') && set({ sections: post.sections.filter((_, j) => j !== i) })}>remove</button>
            </span></div>
            <BiText label="Heading (H2)" max={160} value={s.heading} onChange={(v) => set({ sections: post.sections.map((x, j) => j === i ? { ...x, heading: v } : x) })} />
            <div className="pair">
              <RichField rich minHeight={140} lang="hi" label="पाठ (हिंदी)" value={s.body.hi} onChange={(v) => set({ sections: post.sections.map((x, j) => j === i ? { ...x, body: { ...x.body, hi: v } } : x) })} />
              <RichField rich minHeight={140} lang="en" label="Text (English)" value={s.body.en} onChange={(v) => set({ sections: post.sections.map((x, j) => j === i ? { ...x, body: { ...x.body, en: v } } : x) })} />
            </div>
          </div>
        ))}
        <button className="b ghost" onClick={() => set({ sections: [...post.sections, { heading: { ...E }, body: { ...E } }] })}>+ Add section</button>
      </section>

      <section className="card">
        <h2>Related questions (FAQ)</h2>
        <p className="note">Optional. Shown as open/close questions and sent to Google as FAQ data.</p>
        {post.faqs.map((f, i) => (
          <div className="rep" key={i}>
            <div className="row-h"><b>Question {i + 1}</b><button className="lnk" onClick={() => set({ faqs: post.faqs.filter((_, j) => j !== i) })}>remove</button></div>
            <BiText label="Question" max={300} value={f.q} onChange={(v) => set({ faqs: post.faqs.map((x, j) => j === i ? { ...x, q: v } : x) })} />
            <div className="pair">
              <RichField lang="hi" label="उत्तर" value={f.a.hi} onChange={(v) => set({ faqs: post.faqs.map((x, j) => j === i ? { ...x, a: { ...x.a, hi: v } } : x) })} />
              <RichField lang="en" label="Answer" value={f.a.en} onChange={(v) => set({ faqs: post.faqs.map((x, j) => j === i ? { ...x, a: { ...x.a, en: v } } : x) })} />
            </div>
          </div>
        ))}
        <button className="b ghost" onClick={() => set({ faqs: [...post.faqs, { q: { ...E }, a: { ...E } }] })}>+ Add question</button>
      </section>

      <section className="card">
        <h2>What to read next</h2>
        <p className="note">Up to 6 links shown at the end of the article.</p>
        {post.next.map((n, i) => (
          <div className="rep" key={i}>
            <div className="row-h"><b>Link {i + 1}</b><button className="lnk" onClick={() => set({ next: post.next.filter((_, j) => j !== i) })}>remove</button></div>
            <label>Page
              <select value={internal.some((p) => p.href === n.href) ? n.href : ''} onChange={(e) => {
                const p = internal.find((x) => x.href === e.target.value);
                set({ next: post.next.map((x, j) => j === i ? { ...x, href: e.target.value, label: x.label.hi || x.label.en ? x.label : { hi: '', en: p?.label || '' } } : x) });
              }}>
                <option value="">Choose a page…</option>
                {internal.map((p) => <option key={p.href} value={p.href}>{p.label} ({p.href})</option>)}
              </select>
            </label>
            <BiText label="Link text" max={120} value={n.label} onChange={(v) => set({ next: post.next.map((x, j) => j === i ? { ...x, label: v } : x) })} />
          </div>
        ))}
        {post.next.length < 6 && <button className="b ghost" onClick={() => set({ next: [...post.next, { label: { ...E }, href: '' }] })}>+ Add link</button>}
      </section>

      <section className="card">
        <h2>Search (SEO)</h2>
        <p className="note">Optional. If empty, the title and short answer are used.</p>
        <BiText label="Page title for Google (about 60 characters)" max={120} value={post.metaTitle} onChange={(v) => set({ metaTitle: v })} />
        <BiText area label="Meta description (about 155 characters)" max={320} value={post.metaDescription} onChange={(v) => set({ metaDescription: v })} />
      </section>
    </div>
  );
}
