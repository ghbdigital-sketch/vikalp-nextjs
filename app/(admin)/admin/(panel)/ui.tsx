'use client';
/* Shared admin building blocks: rich text field, bilingual inputs, draft/publish bar, API helper. */
import { useEffect, useRef, useState, type ReactNode } from 'react';

export type Role = 'editor' | 'publisher' | 'admin';
export type Bi = { hi: string; en: string };
export type DocState = {
  published: any; draft: any; publishedAt?: string; publishedBy?: string; draftAt?: string; draftBy?: string;
  history: { i: number; at: string; by: string; note?: string; original: boolean }[];
};
export const canPublish = (r: Role) => r === 'publisher' || r === 'admin';

export const fmt = (iso?: string) =>
  iso ? new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '';

export async function api<T = any>(url: string, body?: unknown): Promise<T> {
  const r = await fetch(url, body === undefined ? { cache: 'no-store' } : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const d = await r.json().catch(() => ({}));
  if (r.status === 401) { location.href = '/admin/login'; throw new Error('Signed out'); }
  if (!r.ok) throw new Error(d.error || 'Request failed (' + r.status + ')');
  return d as T;
}

/** navigate away on purpose (after a save), without the unsaved-changes warning */
export function leaveTo(url: string) { (window as any).__vkLeaving = true; location.href = url; }

/** warn before leaving with unsaved edits */
export function useUnsavedGuard(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { if ((window as any).__vkLeaving) return; e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);
}

export function Msg({ m }: { m: { ok?: string; err?: string } }) {
  if (m.err) return <div className="err" role="alert">{m.err}</div>;
  if (m.ok) return <div className="okm" role="status">{m.ok}</div>;
  return null;
}

/**
 * Small WYSIWYG field. inline = text inside the page design (Enter = line break);
 * rich = article body (paragraphs, lists, sub-headings). Pasting always inserts plain text.
 * The server sanitises everything again on save.
 */
export function RichField({ value, onChange, rich = false, lang, label, changed, minHeight }: {
  value: string; onChange: (v: string) => void; rich?: boolean; lang: 'hi' | 'en'; label?: string; changed?: boolean; minHeight?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ref.current && ref.current.innerHTML !== value) ref.current.innerHTML = value; }, [value]);
  const emit = () => ref.current && onChange(ref.current.innerHTML);
  const cmd = (c: string, arg?: string) => { ref.current?.focus(); document.execCommand(c, false, arg); emit(); };
  const link = () => {
    const url = prompt('Link address (https://…, /page-path, or tel:…)', 'https://');
    if (url) cmd('createLink', url.trim());
  };
  return (
    <div className={'rf' + (changed ? ' ch' : '')}>
      <div className="rft" role="toolbar" aria-label={(label || '') + ' formatting'}>
        <span className="rfl">{label || (lang === 'hi' ? 'हिंदी' : 'English')}</span>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('bold')} title="Bold"><b>B</b></button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('italic')} title="Italic"><i>I</i></button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={link} title="Add link">Link</button>
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('unlink')} title="Remove link">Unlink</button>
        {rich && <>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('insertUnorderedList')} title="Bullet list">• List</button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('formatBlock', 'h3')} title="Sub-heading">H3</button>
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('formatBlock', 'p')} title="Normal paragraph">¶</button>
        </>}
        <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => cmd('removeFormat')} title="Clear bold/italic">Clear</button>
      </div>
      <div
        ref={ref}
        className={'rfe' + (rich ? ' rich' : '')}
        contentEditable
        suppressContentEditableWarning
        lang={lang}
        role="textbox"
        aria-multiline="true"
        aria-label={label || lang}
        style={minHeight ? { minHeight } : undefined}
        onFocus={() => { if (rich) document.execCommand('defaultParagraphSeparator', false, 'p'); }}
        onInput={emit}
        onBlur={emit}
        onPaste={(e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); emit(); }}
        onKeyDown={(e) => {
          if (!rich && e.key === 'Enter') { e.preventDefault(); document.execCommand('insertLineBreak') || document.execCommand('insertHTML', false, '<br>'); emit(); }
        }}
      />
    </div>
  );
}

export function BiText({ value, onChange, label, max, area }: { value: Bi; onChange: (v: Bi) => void; label: string; max?: number; area?: boolean }) {
  const F = (lang: 'hi' | 'en') => {
    const v = value?.[lang] || '';
    const props = { value: v, lang, onChange: (e: any) => onChange({ ...value, [lang]: e.target.value }), maxLength: max, 'aria-label': `${label} (${lang === 'hi' ? 'Hindi' : 'English'})` };
    return (
      <label className="bil">
        <span>{lang === 'hi' ? 'हिंदी' : 'English'}{max ? <small className={v.length > max * 0.9 ? 'warn' : ''}> {v.length}/{max}</small> : null}</span>
        {area ? <textarea rows={3} {...props} /> : <input {...props} />}
      </label>
    );
  };
  return (
    <fieldset className="bif">
      <legend>{label}</legend>
      <div className="pair">{F('hi')}{F('en')}</div>
    </fieldset>
  );
}

/**
 * Status + actions for any CMS document.
 * Save draft (editor) → Preview → Publish (publisher). History lets a publisher load any earlier
 * published version (or the original approved content) back into the draft.
 */
export function DocBar({ state, role, dirty, busy, onAction, previews, extra, isPost }: {
  state: DocState | null; role: Role; dirty: boolean; busy: boolean;
  onAction: (a: string, opts?: { index?: number; note?: string }) => void;
  previews: { label: string; path: string }[]; extra?: ReactNode; isPost?: boolean;
}) {
  const [showHist, setShowHist] = useState(false);
  if (!state) return null;
  const live = isPost
    ? (state.published ? `Live · published by ${state.publishedBy} on ${fmt(state.publishedAt)}` : 'Not live (never published, or unpublished)')
    : (state.published ? `Live: edited version, published by ${state.publishedBy} on ${fmt(state.publishedAt)}` : 'Live: original approved content (no edits published)');
  const draft = state.draft ? `Draft waiting: saved by ${state.draftBy} on ${fmt(state.draftAt)}. Not visible to visitors until published.` : null;
  const pub = canPublish(role);
  return (
    <div className="docbar">
      <div className="st">
        <span className={'pill ' + (state.published ? 'live' : '')}>{live}</span>
        {draft && <span className="pill draft">{draft}</span>}
        {dirty && <span className="pill dirty">Unsaved changes</span>}
      </div>
      <div className="acts">
        <button className="b" disabled={busy || !dirty} onClick={() => onAction('saveDraft')}>Save draft</button>
        {previews.map((p) => (
          <a key={p.path} className={'b ghost' + (dirty || !state.draft ? ' dim' : '')} href={'/api/admin/preview?path=' + encodeURIComponent(p.path)} target="_blank" rel="noopener"
            title={dirty ? 'Save the draft first; preview shows the saved draft' : 'Opens the page with the saved draft'}>{p.label} ↗</a>
        ))}
        {pub ? (
          <button className="b dark" disabled={busy || (!dirty && !state.draft)} onClick={() => {
            const note = prompt('Publish now? Visitors will see these changes.\n\nOptional note for the history (e.g. "IDF approved 5 Dec"):', '');
            if (note !== null) onAction('publish', { note });
          }}>Publish</button>
        ) : <span className="note">Publishing needs a publisher. Save the draft and ask them to review it.</span>}
        {state.draft && <button className="b ghost" disabled={busy} onClick={() => confirm('Throw away the saved draft? The live version is not affected.') && onAction('discard')}>Discard draft</button>}
        {extra}
        <button className="b ghost" onClick={() => setShowHist(!showHist)} aria-expanded={showHist}>History ({state.history.length})</button>
      </div>
      {showHist && (
        <div className="hist">
          <p className="note">Each publish keeps the version it replaced. Loading a version puts it in the draft so you can check it in preview before publishing it again.</p>
          {pub && !isPost && <button className="b ghost sm" disabled={busy} onClick={() => confirm('Load the original approved content into the draft?') && onAction('restore')}>Load original approved content</button>}
          <table>
            <thead><tr><th>Replaced on</th><th>By</th><th>Version that was live before</th><th>Note</th><th></th></tr></thead>
            <tbody>
              {state.history.length ? state.history.map((h) => (
                <tr key={h.i}>
                  <td>{fmt(h.at)}</td><td>{h.by}</td><td>{h.original ? (isPost ? 'Not published' : 'Original approved content') : 'Earlier edited version'}</td><td>{h.note || ''}</td>
                  <td>{pub && <button className="b ghost sm" disabled={busy} onClick={() => confirm('Load this version into the draft?') && onAction('revert', { index: h.i })}>Load into draft</button>}</td>
                </tr>
              )) : <tr><td colSpan={5} className="note">Nothing published yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** standard save/publish flow shared by editors */
export function useDocActions(url: string, key: Record<string, unknown>, work: unknown, setState: (s: DocState) => void, after?: (a: string, s: DocState) => void) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok?: string; err?: string }>({});
  async function run(action: string, opts: { index?: number; note?: string } = {}) {
    setBusy(true); setMsg({});
    try {
      const withData = action === 'saveDraft' || action === 'publish';
      const d = await api<{ state: DocState }>(url, { ...key, action, ...(withData ? { data: work } : {}), ...opts });
      setState(d.state);
      after?.(action, d.state);
      setMsg({ ok: ({ saveDraft: 'Draft saved. Use Preview to check it on the page.', publish: 'Published. The live site is updated.', discard: 'Draft discarded.', revert: 'That version is now in the draft. Preview it, then publish.', restore: 'Original content is now in the draft. Preview it, then publish.', unpublish: 'Unpublished. The article is no longer on the site.' } as any)[action] });
    } catch (e) { setMsg({ err: (e as Error).message }); }
    setBusy(false);
  }
  return { busy, msg, run, setMsg };
}
