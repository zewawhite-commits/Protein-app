import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ChevronDown, ChevronRight, ChevronUp, Loader2, Plus, Search, Trash2 } from 'lucide-react';
import { BASIS, CATS, KINDS, WHEN, useLibrary, type Basis, type Cat, type GuideKind, type When } from '@/lib/wellness';
import { NotOwner, blank, changeGuide, loadManage, slug, toForm, toGuide, type Form, type ManageOne, type ManageRow } from '@/lib/guideEdit';
import { goBack } from '@/lib/back';
import { addDays, todayKey } from '@/lib/dates';
import { BackButton } from '@/components/BackHeader';
import { cx } from '@/components/ui';
import { haptic, toast } from '@/components/fx';
import { GuideBody } from './Library';
import { Photo } from '@/components/Wellness';
import { guidePhoto } from '@/lib/wellnessPhotos';

const Page = ({ title, back, children, action }: { title: string; back: () => void; children: ReactNode; action?: ReactNode }) => (
  <div className="mx-auto min-h-dvh max-w-lg px-5 pb-32" data-testid="library-manage"><header className="pt-safe flex items-center gap-3 pb-4"><BackButton onClick={back} /><h1 className="page-title min-w-0 flex-1">{title}</h1>{action}</header>{children}</div>
);
const Problem = ({ e }: { e: Error }) => <p className="py-14 text-center text-[15px] text-silver">{e instanceof NotOwner ? 'This page is only for the app owner.' : e.message}</p>;
const Wait = () => <p className="flex justify-center py-16 text-silver" aria-label="Loading"><Loader2 className="animate-spin" /></p>;

type Show = 'all' | 'published' | 'draft' | 'hidden' | 'review';
/** Older than a year: the facts need checking again. */
const due = (r: ManageRow) => r.checked < addDays(todayKey(), -365);

/** Owner only: every article, and where it stands. */
export default function LibraryManage() {
  const nav = useNavigate(), [rows, setRows] = useState<ManageRow[] | null>(null), [error, setError] = useState<Error | null>(null), [q, setQ] = useState(''), [show, setShow] = useState<Show>('all');
  useEffect(() => { loadManage<{ items: ManageRow[] }>().then((d) => setRows(d.items), setError); }, []);
  const is: Record<Show, (r: ManageRow) => boolean> = { all: () => true, published: (r) => r.status === 'published', draft: (r) => r.draft, hidden: (r) => r.status === 'hidden', review: due };
  const list = (rows ?? []).filter((r) => is[show](r) && `${r.title} ${r.id} ${r.sub}`.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <Page title="Edit the library" back={() => goBack(nav, '/library')} action={rows && <Link to="/library/manage/new" className="grid h-11 w-11 place-items-center rounded-full bg-primary text-on-primary" aria-label="New article" data-testid="new-article"><Plus size={21} /></Link>}>
      {error ? <Problem e={error} /> : !rows ? <Wait /> : (
        <>
          <label className="relative block"><Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-silver" /><input className="field !h-12 !pl-11" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find an article" aria-label="Find an article" /></label>
          <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5">{([['all', 'All'], ['published', 'Published'], ['draft', 'Drafts'], ['hidden', 'Unpublished'], ['review', 'Needs a review']] as [Show, string][]).map(([k, l]) => <button key={k} onClick={() => { haptic(); setShow(k); }} aria-pressed={show === k} className={cx('chip shrink-0', show === k && 'chip-on')}>{l} {rows.filter(is[k]).length}</button>)}</div>
          <div className="mt-2 divide-y divide-line" data-testid="manage-list">{list.slice(0, 400).map((r) => (
            <Link key={r.id} to={`/library/manage/${r.id}`} className="flex items-center gap-3 py-3"><span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-semibold">{r.title || r.id}</span><span className="block truncate text-[14px] text-silver">{CATS.find((c) => c.id === r.cat)?.label} · {r.sub || 'No topic'}</span></span>
              {r.status !== 'published' ? <Tag warn>{r.status === 'hidden' ? 'Unpublished' : 'Draft'}</Tag> : r.draft ? <Tag warn>Has a draft</Tag> : due(r) ? <Tag warn>Review</Tag> : null}<ChevronRight size={18} className="shrink-0 text-dim" /></Link>
          ))}{!list.length && <p className="py-14 text-center text-[15px] text-silver">Nothing here.</p>}</div>
        </>
      )}
    </Page>
  );
}
const Tag = ({ children, warn }: { children: ReactNode; warn?: boolean }) => <span className={cx('shrink-0 rounded-full px-2.5 py-1 text-[12px] font-semibold', warn ? 'bg-warn/15 text-warn' : 'bg-accent/10 text-accent')}>{children}</span>;

const Field = ({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) => <label className="mt-5 block"><span className="block text-[15px] font-semibold">{label}</span>{hint && <span className="block text-[13px] text-silver">{hint}</span>}<span className="mt-1.5 block">{children}</span></label>;

/** Owner only: one article. Saving keeps a draft; members see it when it's published. */
export function LibraryEdit() {
  const { id = 'new' } = useParams(), nav = useNavigate(), { list } = useLibrary(), isNew = id === 'new';
  const [f, setF] = useState<Form | null>(isNew ? blank() : null), [at, setAt] = useState<ManageOne | null>(null), [error, setError] = useState<Error | null>(null);
  const [busy, setBusy] = useState(''), [bad, setBad] = useState<{ error: string; problems?: string[] } | null>(null), [look, setLook] = useState(false), [dirty, setDirty] = useState(false);
  const load = (x: string) => loadManage<ManageOne>(x).then((d) => { setAt(d); setF(toForm(d.guide)); setDirty(false); }, setError);
  useEffect(() => { if (isNew) { setF(blank()); setAt(null); void loadManage().catch(setError); } else void load(id); }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!dirty) return; const stay = (e: BeforeUnloadEvent) => e.preventDefault(); window.addEventListener('beforeunload', stay); return () => window.removeEventListener('beforeunload', stay); }, [dirty]);
  const subs = useMemo(() => [...new Set(list.filter((g) => g.cat === f?.cat).map((g) => g.sub))], [list, f?.cat]);
  const back = () => { if (!dirty || confirm('Leave without saving?')) goBack(nav, '/library/manage'); };
  if (error) return <Page title="Edit article" back={back}><Problem e={error} /></Page>;
  if (!f) return <Page title="Edit article" back={back}><Wait /></Page>;
  const set = (o: Partial<Form>) => { setF({ ...f, ...o }); setDirty(true); setBad(null); };
  const sec = (i: number, o: Partial<Form['sections'][number]>) => set({ sections: f.sections.map((s, n) => (n === i ? { ...s, ...o } : s)) });
  const move = (i: number, by: number) => { const s = [...f.sections], [x] = s.splice(i, 1); s.splice(i + by, 0, x); set({ sections: s }); };
  const run = async (what: Parameters<typeof changeGuide>[0], done: string) => {
    haptic(); setBusy(what); setBad(null);
    const g = toGuide(f), r = await changeGuide(what, what === 'save' || what === 'publish' ? { guide: g } : { id: g.id });
    setBusy('');
    if (r) { setBad(r); return; }
    toast(done); setDirty(false);
    if (isNew) nav(`/library/manage/${g.id}`, { replace: true }); else void load(g.id);
  };
  const g = toGuide(f), area = (k: 'steps' | 'safety' | 'help' | 'src' | 'next' | 'tags', n: number) => <textarea className="field !h-auto py-3 leading-relaxed" rows={n} value={f[k]} onChange={(e) => set({ [k]: e.target.value })} />;
  return (
    <Page title={isNew ? 'New article' : 'Edit article'} back={back} action={at && <Tag warn={!at.published}>{at.hidden ? 'Unpublished' : !at.published ? 'Draft' : at.draft ? 'Has a draft' : 'Published'}</Tag>}>
      <div className="flex gap-2">{([[false, 'Edit'], [true, 'Preview']] as const).map(([v, l]) => <button key={l} onClick={() => setLook(v)} aria-pressed={look === v} className={cx('chip', look === v && 'chip-on')}>{l}</button>)}</div>
      {look ? <div className="mt-4" data-testid="preview"><Photo src={f.image.trim() || guidePhoto(g)} className="mb-4 aspect-[16/10] rounded-[20px]" /><p className="text-[14px] font-semibold text-accent">{CATS.find((c) => c.id === g.cat)!.label}</p><h2 className="mt-1 text-[26px] font-extrabold leading-tight">{g.title || 'No title yet'}</h2><p className="mt-1.5 text-[16px] text-silver">{g.sum}</p><GuideBody g={{ ...g, min: 1 }} t={{ ...g, sources: g.src, checked: g.checked ?? todayKey() }} /></div> : (
        <>
          <Field label="Title"><input className="field" value={f.title} maxLength={80} onChange={(e) => set({ title: e.target.value, ...(isNew && (!f.id || f.id === slug(f.title)) && { id: slug(e.target.value) }) })} data-testid="a-title" /></Field>
          {isNew && <Field label="Address" hint="Small letters, numbers and dashes. It can’t be changed later."><input className="field" value={f.id} onChange={(e) => set({ id: e.target.value })} autoCapitalize="none" /></Field>}
          <Field label="Description" hint="One line under the title."><input className="field" value={f.sum} maxLength={200} onChange={(e) => set({ sum: e.target.value })} data-testid="a-sum" /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Category"><select className="field" value={f.cat} onChange={(e) => set({ cat: e.target.value as Cat, sub: '' })}>{CATS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}</select></Field>
            <Field label="Type"><select className="field" value={f.kind} onChange={(e) => set({ kind: e.target.value as GuideKind })} data-testid="a-kind">{KINDS.map((k) => <option key={k.id} value={k.id}>{k.one}</option>)}</select></Field>
          </div>
          <Field label="Topic"><input className="field" value={f.sub} list="topics" maxLength={40} onChange={(e) => set({ sub: e.target.value })} data-testid="a-sub" /><datalist id="topics">{subs.map((s) => <option key={s} value={s} />)}</datalist></Field>
          <label className="mt-5 flex h-11 items-center gap-3 text-[16px] font-semibold"><input type="checkbox" className="h-5 w-5 accent-[rgb(var(--accent))]" checked={f.easy} onChange={(e) => set({ easy: e.target.checked })} /> Good for beginners</label>
          <Field label="Search words" hint="What people would type, with commas.">{area('tags', 2)}</Field>
          {f.kind === 'routine' && <><Field label="When"><select className="field" value={f.when} onChange={(e) => set({ when: e.target.value as When })}>{(Object.keys(WHEN) as When[]).map((w) => <option key={w} value={w}>{WHEN[w]}</option>)}</select></Field><Field label="Steps" hint="One on each line. Add a detail after a | line.">{area('steps', 6)}</Field></>}
          <h2 className="section-title mt-8">Sections</h2>
          <p className="text-[13px] text-silver">Start every line with “- ” for a list.</p>
          {f.sections.map((s, i) => (
            <div key={i} className="mt-4 border-t border-line pt-4" data-testid="a-section">
              <div className="flex items-center gap-2"><input className="field min-w-0 flex-1" value={s.h} placeholder="Heading" aria-label={`Heading ${i + 1}`} onChange={(e) => sec(i, { h: e.target.value })} />
                <button className="grid h-11 w-9 place-items-center disabled:opacity-30" disabled={!i} onClick={() => move(i, -1)} aria-label="Move up"><ChevronUp size={19} /></button><button className="grid h-11 w-9 place-items-center disabled:opacity-30" disabled={i === f.sections.length - 1} onClick={() => move(i, 1)} aria-label="Move down"><ChevronDown size={19} /></button>
                <button className="grid h-11 w-9 place-items-center text-danger" onClick={() => set({ sections: f.sections.filter((_, n) => n !== i) })} aria-label="Remove section"><Trash2 size={18} /></button></div>
              <select className="field mt-2" value={s.b} aria-label="Evidence" onChange={(e) => sec(i, { b: e.target.value as Basis })}>{(Object.keys(BASIS) as Basis[]).map((b) => <option key={b} value={b}>{BASIS[b].label}</option>)}</select>
              <textarea className="field mt-2 !h-auto py-3 leading-relaxed" rows={5} value={s.t} placeholder="Text" aria-label={`Text ${i + 1}`} onChange={(e) => sec(i, { t: e.target.value })} />
            </div>
          ))}
          <button onClick={() => set({ sections: [...f.sections, { h: '', b: 'general', t: '' }] })} className="btn-ghost mt-3 w-full"><Plus size={18} /> Add a section</button>
          <Field label="Safety notes" hint="One on each line.">{area('safety', 3)}</Field>
          <Field label="When to see someone">{area('help', 2)}</Field>
          <Field label="Sources" hint="One on each line: Name | https://link">{area('src', 4)}</Field>
          <Field label="Related guides" hint="Their addresses, with commas.">{area('next', 2)}</Field>
          <Field label="Picture link" hint="Optional. Only a picture you have the right to use."><input className="field" value={f.image} inputMode="url" placeholder="https://" onChange={(e) => set({ image: e.target.value })} /></Field>
          <Field label="Sources last checked"><span className="flex gap-2"><input type="date" className="field min-w-0 flex-1" value={f.checked} max={todayKey()} onChange={(e) => set({ checked: e.target.value })} /><button type="button" onClick={() => set({ checked: todayKey() })} className="btn-ghost shrink-0" data-testid="checked-today">Today</button></span></Field>
          {at && (at.draft || at.published || at.hidden) && <div className="mt-8 divide-y divide-line border-t border-line">
            {at.published && <button disabled={!!busy} onClick={() => void run('unpublish', 'Unpublished')} className="block h-12 w-full text-left font-semibold text-danger" data-testid="unpublish">Unpublish</button>}
            {at.hidden && <button disabled={!!busy} onClick={() => void run('republish', 'Published again')} className="block h-12 w-full text-left font-semibold text-accent" data-testid="republish">Publish the last version again</button>}
            {at.draft && (at.edited || at.builtIn) && <button disabled={!!busy} onClick={() => { if (confirm('Throw this draft away?')) void run('discard', 'Draft removed'); }} className="block h-12 w-full text-left font-semibold text-danger" data-testid="discard">Throw the draft away</button>}
          </div>}
        </>
      )}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface pb-safe"><div className="mx-auto max-w-lg px-5 py-3">
        {bad && <div className="mb-3 max-h-40 overflow-y-auto text-[14px] text-danger" role="alert" data-testid="problems"><b>{bad.error}</b>{bad.problems && <ul className="mt-1 list-disc pl-5">{bad.problems.map((p) => <li key={p}>{p}</li>)}</ul>}</div>}
        <div className="flex gap-3"><button disabled={!!busy} onClick={() => void run('save', 'Draft saved')} className="btn-ghost flex-1" data-testid="save-draft">{busy === 'save' ? 'Saving…' : 'Save draft'}</button><button disabled={!!busy} onClick={() => void run('publish', 'Published')} className="btn-primary flex-1" data-testid="publish">{busy === 'publish' ? 'Publishing…' : 'Publish'}</button></div>
      </div></div>
    </Page>
  );
}
