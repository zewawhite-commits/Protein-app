import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Archive, ArchiveRestore, Bookmark, CalendarDays, Check, ChefHat, ClipboardList, Copy, Dumbbell, FolderOpen, Leaf, MoreHorizontal, PersonStanding, Pencil, Search, ShoppingCart, Trash2, UtensilsCrossed, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { BackHeader } from '@/components/BackHeader';
import { Empty, Segmented, Sheet, cx } from '@/components/ui';
import { haptic, toast } from '@/components/fx';
import { PlanMenu, SAVED_PLACE, StatusPill, archiveMark, planWhen } from '@/components/PlanBar';
import { WellnessForm, syncReminder } from '@/components/CoachActions';
import { KIND_NAME, matches, useSavedItems, type SavedItem, type SavedKind } from '@/lib/savedItems';
import { daysList, isDay } from '@/lib/wellnessPlan';
import { lastDays } from '@/lib/wellness';
import { goBack } from '@/lib/back';
import { formatDay, todayKey } from '@/lib/dates';

type Tab = 'active' | 'saved' | 'completed' | 'archived';
type Sort = 'new' | 'old' | 'name';
const ICON: Record<SavedKind, typeof Search> = { plan: CalendarDays, workout: Dumbbell, session: PersonStanding, meal: UtensilsCrossed, recipe: ChefHat, grocery: ShoppingCart, wellness: Leaf, review: ClipboardList, advice: Bookmark };
const KINDS: SavedKind[] = ['plan', 'meal', 'recipe', 'workout', 'session', 'wellness', 'grocery', 'review', 'advice'];
const tabOf = (i: SavedItem): Tab => (i.archived ? 'archived' : i.status === 'active' || i.status === 'paused' ? 'active' : i.status === 'completed' ? 'completed' : 'saved');
const NOTHING: Record<Tab, [string, string]> = {
  active: ['Nothing in use', 'Start a saved plan and it shows here.'], saved: ['Nothing saved yet', 'Plans, meals, recipes, workouts and advice you keep show here.'],
  completed: ['Nothing finished yet', 'Plans stay here when they end, so you can use them again.'], archived: ['Nothing archived', 'Archive something to keep it out of the way without deleting it.'],
};

/** Everything kept, in one place. Each thing opens where it's used. */
export default function MyPlans() {
  const nav = useNavigate(), [params, setParams] = useSearchParams(), items = useSavedItems(), today = todayKey();
  const openId = params.get('open'), one = openId ? items.find((i) => i.id === openId) : undefined;
  const live = items.filter((i) => !i.archived);
  const type = KINDS.find((k) => k === params.get('type'));
  const asked = params.get('tab') as Tab | null, has = (t: Tab) => items.some((i) => tabOf(i) === t && (!type || i.kind === type));
  const tab: Tab = asked ?? (has('active') ? 'active' : 'saved');
  const [q, setQ] = useState(''), [sort, setSort] = useState<Sort>('new'), [menu, setMenu] = useState<SavedItem | null>(null);
  const put = (p: Record<string, string | undefined>) => { const n = new URLSearchParams(params); for (const [k, v] of Object.entries(p)) if (v) n.set(k, v); else n.delete(k); setParams(n, { replace: true }); };
  // A search looks everywhere except the archive, whichever tab is open.
  const shown = items.filter((i) => (!type || i.kind === type) && (q.trim() ? (tab === 'archived') === i.archived && matches(i, q) : tabOf(i) === tab))
    .sort((a, b) => (sort === 'name' ? a.title.localeCompare(b.title) : sort === 'old' ? a.date - b.date : Number(b.status === 'active') - Number(a.status === 'active') || b.date - a.date));
  const open = (i: SavedItem) => { haptic(); if (i.to.startsWith('/my-plans')) put({ open: i.id }); else nav(i.to); };
  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-16" data-testid="my-plans">
      <BackHeader title={SAVED_PLACE} onBack={() => goBack(nav, '/coach')} />
      <div className="flex items-center gap-2 rounded-full bg-surface px-4"><Search size={17} className="text-silver" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search everything you’ve saved" aria-label="Search everything you’ve saved" className="h-12 min-w-0 flex-1 bg-transparent text-[16px] outline-none" data-testid="saved-search" />{q && <button onClick={() => setQ('')} className="grid h-11 w-9 place-items-center" aria-label="Clear"><X size={17} /></button>}</div>
      <div className="mt-3"><Segmented<Tab> full value={tab} onChange={(t) => { haptic(); put({ tab: t }); }} options={[{ value: 'active', label: 'Active' }, { value: 'saved', label: 'Saved' }, { value: 'completed', label: 'Completed' }, { value: 'archived', label: 'Archived' }]} /></div>
      <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 no-scrollbar" role="group" aria-label="Show">
        <button onClick={() => put({ type: undefined })} aria-pressed={!type} className={cx('chip !h-10 shrink-0 text-[14px]', !type && 'chip-on')}>All</button>
        {KINDS.filter((k) => k === type || items.some((i) => i.kind === k)).map((k) => <button key={k} onClick={() => { haptic(); put({ type: type === k ? undefined : k }); }} aria-pressed={type === k} className={cx('chip !h-10 shrink-0 text-[14px]', type === k && 'chip-on')} data-testid={`type-${k}`}>{KIND_NAME[k][1]}</button>)}
      </div>
      {shown.length > 1 && <label className="mt-3 flex items-center justify-end gap-2 text-[14px] text-silver">Sort<select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-10 rounded-full bg-surface px-3 text-[14px] font-semibold text-ink" data-testid="saved-sort"><option value="new">Newest</option><option value="old">Oldest</option><option value="name">Name</option></select></label>}
      {shown.length > 0 ? <ul className="mt-2 divide-y divide-line" data-testid="saved-list">{shown.map((i) => { const Icon = ICON[i.kind]; return (
        <li key={i.kind + i.id} className="flex items-center gap-1" data-testid="saved-row">
          <button onClick={() => open(i)} className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left" data-testid="saved-open">
            <Icon size={20} className="shrink-0 text-accent" />
            <span className="min-w-0 flex-1"><span className="block truncate text-[16px] font-semibold">{i.title}</span><span className="num block truncate text-[14px] text-silver">{[KIND_NAME[i.kind][0], i.sub, (i.kind === 'plan' || i.kind === 'workout') && i.status !== 'paused' && planWhen(i, i.status, today), formatDay(new Date(i.date).toLocaleDateString('en-CA'), { day: 'numeric', month: 'short' })].filter(Boolean).slice(0, 3).join(' · ')}</span></span>
            {(i.status === 'draft' || i.status === 'paused' || (i.status === 'active' && i.kind !== 'grocery')) && <StatusPill status={i.status} />}
          </button>
          <button onClick={() => setMenu(i)} className="grid h-11 w-9 shrink-0 place-items-center text-silver" aria-label={`More for ${i.title}`} data-testid="saved-more"><MoreHorizontal size={19} /></button>
        </li>); })}</ul>
        : q.trim() ? <p className="mt-10 text-center text-[15px] text-silver" data-testid="saved-none">Nothing you’ve saved matches “{q.trim()}”.</p>
        : <div className="mt-8"><Empty icon={<FolderOpen size={24} />} title={NOTHING[tab][0]} body={NOTHING[tab][1]} action={!live.length ? <Link to="/coach?do=actions" className="btn-primary">See what Coach can make</Link> : undefined} /></div>}
      {type === 'recipe' && <Link to="/recipes?tab=mine" className="btn-ghost mt-4 w-full">All my recipes</Link>}
      {(menu?.kind === 'plan' || menu?.kind === 'workout') && <PlanMenu kind={menu.kind === 'plan' ? 'meal' : 'workout'} id={menu.id} open onClose={() => setMenu(null)} onGone={() => setMenu(null)} onOpen={(id) => nav(menu.kind === 'plan' ? `/coach?view=plan&sub=ai&open=${id}` : `/coach?view=workouts&open=${id}`)} />}
      {menu && menu.kind !== 'plan' && menu.kind !== 'workout' && <ItemMenu item={menu} onClose={() => setMenu(null)} />}
      {one && one.kind === 'wellness' && <WellnessView id={one.id} onClose={() => put({ open: undefined })} />}
      {one && (one.kind === 'advice' || one.kind === 'review') && <Reading item={one} onClose={() => put({ open: undefined })} />}
    </div>
  );
}

function Reading({ item, onClose }: { item: SavedItem; onClose: () => void }) {
  const text = useStore((s) => s.settings.coachSaved?.find((x) => x.id === item.id)?.text);
  return <Sheet open onClose={onClose} title={item.title}><p className="whitespace-pre-wrap text-[16px] leading-relaxed" data-testid="saved-text">{text}</p></Sheet>;
}

/** Rename, copy, archive and delete for everything that isn't a meal plan or workout plan. */
function ItemMenu({ item: i, onClose }: { item: SavedItem; onClose: () => void }) {
  const s = useStore.getState(), [name, setName] = useState<string | null>(null);
  const copies = i.kind !== 'grocery' && !i.guide;
  function rename() {
    const t = name?.trim(); if (!t) return;
    if (i.kind === 'grocery') { const l = s.groceryLists.find((x) => x.id === i.id); if (l) s.saveGroceryList({ ...l, name: t }); }
    else if (i.kind === 'wellness') { const w = s.wellnessPlans.find((x) => x.id === i.id); if (w) syncReminder(s.saveWellness({ ...w, title: t }), i.id); }
    else if (i.kind === 'session') { const r = s.routines.find((x) => x.id === i.id); if (r) s.saveRoutine({ ...r, name: t }); }
    else if (i.kind === 'meal') { const m = s.savedMeals.find((x) => x.id === i.id); if (m) s.updateSavedMeal(i.id, { name: t, items: m.items }); }
    else archiveMark(i.id, { name: t });
    onClose(); toast('Renamed');
  }
  function copy() {
    const t = `${i.title} (copy)`, now = Date.now();
    if (i.kind === 'wellness') { const w = s.wellnessPlans.find((x) => x.id === i.id); if (w) s.saveWellness({ ...w, id: undefined, title: t, status: 'saved', time: undefined }); }
    else if (i.kind === 'meal') s.copySavedMeal(i.id, t);
    else if (i.kind === 'recipe') { const r = s.savedRecipes.find((x) => x.id === i.id); if (r) s.saveRecipe({ ...r.recipe, title: t }); }
    else if (i.kind === 'session') { const r = s.routines.find((x) => x.id === i.id); if (r) s.saveRoutine({ name: t, exercises: r.exercises }); }
    else { const r = s.settings.coachSaved?.find((x) => x.id === i.id); if (r) s.updateSettings({ coachSaved: [{ ...r, id: crypto.randomUUID(), title: t, createdAt: now, updatedAt: now }, ...(s.settings.coachSaved ?? [])] }); }
    onClose(); toast('Copy made');
  }
  function archive() {
    if (i.kind === 'grocery') { const l = s.groceryLists.find((x) => x.id === i.id); if (l) s.saveGroceryList({ ...l, status: i.archived ? 'active' : 'archived' }); }
    else { if (!i.archived && i.kind === 'wellness' && !i.guide && i.status === 'active') { s.setWellnessStatus(i.id, 'paused'); syncReminder(undefined, i.id); } archiveMark(i.id, { archived: !i.archived }); }
    onClose(); toast(i.archived ? 'Moved back' : 'Archived');
  }
  function remove() {
    if (!window.confirm(i.guide ? `Take “${i.title}” out of your saved routines?` : `Delete “${i.title}”? This can’t be undone.`)) return;
    onClose();
    if (i.guide) s.toggleSavedGuide(i.id);
    else if (i.kind === 'wellness') { syncReminder(undefined, i.id); s.removeWellness(i.id); }
    else if (i.kind === 'meal') s.removeSavedMeal(i.id);
    else if (i.kind === 'recipe') s.removeRecipe(i.id);
    else if (i.kind === 'session') s.removeRoutine(i.id);
    else if (i.kind === 'grocery') s.removeGroceryList(i.id);
    else s.removeCoachSaved(i.id);
    toast(i.guide ? 'Taken out' : 'Deleted');
  }
  const row = 'flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left text-[15px]';
  return (
    <Sheet open onClose={onClose} title={name == null ? i.title : 'Rename'}>
      {name == null ? <div data-testid="item-menu">
        {!i.guide && <button onClick={() => setName(i.title)} className={row} data-testid="menu-rename"><Pencil size={17} /> Rename</button>}
        {copies && <button onClick={copy} className={row} data-testid="menu-copy"><Copy size={17} /> Make a copy</button>}
        <button onClick={archive} className={row} data-testid="menu-archive">{i.archived ? <><ArchiveRestore size={17} /> Take out of the archive</> : <><Archive size={17} /> Archive</>}</button>
        <button onClick={remove} className={cx(row, 'text-danger')} data-testid="menu-delete"><Trash2 size={17} /> {i.guide ? 'Take out of saved' : 'Delete'}</button>
      </div> : <form onSubmit={(e) => { e.preventDefault(); rename(); }}><input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className="field" aria-label="Name" data-testid="rename-input" /><button className="btn-primary mt-3 w-full" disabled={!name.trim()} data-testid="rename-save">Save</button></form>}
    </Sheet>
  );
}

/** One routine: its steps, today's tick, the last week, and what can be done with it. */
function WellnessView({ id, onClose }: { id: string; onClose: () => void }) {
  const p = useStore((s) => s.wellnessPlans.find((x) => x.id === id)), log = useStore((s) => s.routineDays) ?? [], setDone = useStore((s) => s.setRoutineDone);
  const [editing, setEditing] = useState(false), today = todayKey();
  if (!p) return null;
  const done = (d: string) => log.some((x) => x.id === `${id}:${d}`), status = p.status ?? 'saved';
  const go = (to: 'active' | 'paused' | 'completed') => { haptic(); const s = useStore.getState(); s.setWellnessStatus(id, to); syncReminder(useStore.getState().wellnessPlans.find((x) => x.id === id), id); toast(to === 'active' ? 'Routine started' : to === 'paused' ? 'Paused' : 'Marked as finished'); };
  if (editing) return <WellnessForm kind={p.kind} edit={p} onClose={() => setEditing(false)} />;
  const week = lastDays(7);
  return (
    <Sheet open onClose={onClose} title={p.title}>
      <div data-testid="wellness-view">
        <div className="flex items-center justify-between gap-3"><p className="text-[15px] text-silver">{daysList(p.weekdays)}{p.time ? `, reminder at ${p.time}` : ''}</p><StatusPill status={status} /></div>
        <ol className="mt-3 divide-y divide-line">{p.steps.map((x, i) => <li key={x} className="flex gap-3 py-2.5 text-[16px]"><span className="num w-5 text-silver">{i + 1}</span>{x}</li>)}</ol>
        {status === 'active' && <>
          <div className="mt-4 flex justify-between" aria-label="Last 7 days">{week.map((d) => <span key={d} className="text-center text-[13px] text-silver">{formatDay(d, { weekday: 'narrow' })}<span className={cx('mt-1 grid h-8 w-8 place-items-center rounded-full', done(d) ? 'bg-primary text-on-primary' : isDay(p, d) ? 'bg-raised' : '')}>{done(d) && <Check size={15} />}</span></span>)}</div>
          <button onClick={() => { haptic(); setDone(id, today, !done(today)); }} aria-pressed={done(today)} className={cx('mt-4 w-full', done(today) ? 'btn-ghost' : 'btn-primary')} data-testid="wellness-done">{done(today) ? <><Check size={17} /> Done today</> : 'Mark today as done'}</button>
        </>}
        <div className="mt-2 flex gap-2">
          <button onClick={() => setEditing(true)} className="btn-ghost !h-11 flex-1 text-[15px]" data-testid="wellness-edit">Change</button>
          {status === 'active' ? <><button onClick={() => go('paused')} className="btn-ghost !h-11 flex-1 text-[15px]" data-testid="wellness-pause">Pause</button><button onClick={() => go('completed')} className="btn-ghost !h-11 flex-1 text-[15px]">Finish</button></>
            : <button onClick={() => go('active')} className="btn-primary !h-11 flex-1 text-[15px]" data-testid="wellness-go">{status === 'paused' ? 'Resume' : 'Start'}</button>}
        </div>
      </div>
    </Sheet>
  );
}
