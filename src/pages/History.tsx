import { RecentlyDeleted } from '@/components/RecentlyDeleted';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, BarChart3, BookOpen, Bookmark, CalendarDays, Camera, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, ClipboardList, Copy, Dumbbell, GripVertical, FileText, Images, ArchiveRestore, Mic, Pencil, ListChecks, MessageCircle, MoreHorizontal, MoveRight, Plus, Rows3, Scale, Search, Trash2, UtensilsCrossed, XCircle, CopyPlus, Repeat } from 'lucide-react';
import { pastChats } from '@/lib/chats';
import { useStore, goalOn } from '@/store/useStore';
import { useFoodLookup, usePhotoUrl } from '@/lib/hooks';
import { knownTotals, sumEntries, nutrientsFor } from '@/lib/nutrition';
import { addDays, formatDay, fromKey, relativeDay, toKey, todayKey } from '@/lib/dates';
import { splitName } from '@/lib/foods';
import type { LogEntry, Meal, Per100 } from '@/lib/types';
import { Empty, PageHeader, Ring, Segmented, Sheet, cx, fmt } from '@/components/ui';
import { ActivitySummary } from '@/components/Movement';
import { ExerciseList } from '@/components/LogMenu';
import { WaterCard, waterGoal } from '@/components/Water';
import { SleepCard } from '@/components/Sleep';
import { FoodSheet } from '@/components/FoodSheet';
import { PlanCheckSheet, confirmAllPlanned, skipAllPlanned } from '@/components/PlanCheck';
import { EntryRow } from '@/components/EntryRow';
import { MealDateSheet } from '@/components/MealDateSheet';
import { dailyTargets } from '@/lib/energy';
import { adjustTargets } from '@/lib/dayTargets';
import { DayNote } from '@/components/DayNote';
import { NutrientSources } from '@/components/NutrientSources';
import { MealSectionsSheet } from '@/components/MealSections';
import { PlateRow } from '@/components/PlateRow';
import { diaryBlocks, planBlocks } from '@/lib/plates';
import { NutrientBreakdown, NutrientList, usePriorityNutrients } from '@/components/Nutrients';
import { NUTRIENTS } from '@/lib/nutrients';
import { isCustomMeal, mealLabel, useMealOptions } from '@/lib/meals';
import { clock } from '@/components/MealPicker';
import { AddMealSheet } from '@/components/AddMeal';
import { STATUS_LABEL, copyPlan, dayStatus, eatenOf, groupKey, isPhotoOnly, type DayStatus } from '@/lib/diary';
import { entryAsFood } from './Today';
import { haptic, tappedTwice, toast } from '@/components/fx';

type View = 'day' | 'calendar' | 'days' | 'photos';
const VIEWS: View[] = ['day', 'calendar', 'days', 'photos'];

/** Copy entries to a day and meal (a future day makes them planned), with Undo. */
function copyTo(list: LogEntry[], date: string, meal?: Meal) {
  if (tappedTwice(`copy:${date}:${list[0]?.id}`)) return;
  const { addEntry, removeEntry } = useStore.getState();
  const made = copyPlan(list, date, todayKey(), meal).map((x) => addEntry({ ...x, food: { ...x.food, id: x.foodId } as never }));
  toast(`Copied ${made.length} item${made.length === 1 ? '' : 's'} to ${relativeDay(date)}${made.some((m) => m.planned) ? ' (planned)' : ''}`, { action: { label: 'Undo', run: () => made.forEach((x) => removeEntry(x.id)) } });
}

/** Move entries to another day or meal. Moving to a future day turns them into a plan. */
function moveTo(list: LogEntry[], date: string, meal: Meal) {
  const { updateEntry } = useStore.getState();
  const before = list.map((e) => ({ id: e.id, date: e.date, meal: e.meal, planned: e.planned }));
  for (const e of list) updateEntry(e.id, { date, meal, ...(date > todayKey() ? { planned: true } : {}) });
  toast(`Moved ${list.length} item${list.length === 1 ? '' : 's'} to ${mealLabel(meal)}, ${relativeDay(date)}`, { action: { label: 'Undo', run: () => before.forEach((b) => updateEntry(b.id, { date: b.date, meal: b.meal, planned: b.planned })) } });
}

/** Delete entries, with Undo instead of asking first (photos are kept so Undo brings them back). */
function removeAll(list: LogEntry[], what: string) {
  if (!list.length) return false;
  const { removeEntry } = useStore.getState();
  for (const e of list) removeEntry(e.id, { keepPhoto: true });
  const ids = new Set(list.map((e) => e.id));
  toast(`Deleted ${what}`, { action: { label: 'Undo', run: () => useStore.setState((s) => ({ entries: [...s.entries, ...list], deleted: Object.fromEntries(Object.entries(s.deleted).filter(([k]) => !ids.has(k))) })) } });
  return true;
}

export default function History() {
  const [params, setParams] = useSearchParams();
  const v = params.get('view') as View | null;
  const view: View = v && VIEWS.includes(v) ? v : 'day';
  const date = params.get('date') ?? todayKey();
  const back = params.get('back') as View | null;
  const [q, setQ] = useState('');
  // The view, the selected date and where you came from live in the address, so refresh and Back keep them.
  const go = (next: Partial<{ view: View; date: string; back: View | null }>) => {
    const p = new URLSearchParams(params);
    for (const [k, val] of Object.entries(next)) { if (val == null) p.delete(k); else p.set(k, val); }
    setParams(p, { replace: true });
  };
  const open = (d: string, from: View) => { haptic(); go({ view: 'day', date: d, back: from }); window.scrollTo({ top: 0 }); };
  return (
    <div className="animate-fade-up pb-28">
      <PageHeader title="Diary" right={<Link to="/recipes" className="hit flex items-center gap-1.5 text-sm font-semibold text-accent" data-testid="diary-recipes"><BookOpen size={16} /> Recipes</Link>} />
      <div className="mb-4"><Segmented full value={view} onChange={(x) => go({ view: x, back: null })} options={[{ value: 'day', label: 'Day' }, { value: 'calendar', label: 'Calendar' }, { value: 'days', label: 'All days' }, { value: 'photos', label: 'Photos' }]} /></div>
      {view === 'days' && (
        <div className="relative mb-3">
          <Search size={18} strokeWidth={2.4} className="absolute left-5 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find a food or meal"
            className="h-12 w-full rounded-full bg-surface pl-12 pr-4 font-semibold outline-none placeholder:font-medium placeholder:text-dim focus:ring-2 focus:ring-ink/80"
            style={{ boxShadow: 'var(--shadow)' }}
            data-testid="days-search"
          />
        </div>
      )}
      {view === 'day' && date <= todayKey() && (
        <div className="mb-4 grid grid-cols-3 gap-2 text-sm font-semibold" role="group" aria-label="Add to diary" data-testid="diary-add">
          {([[`/add?date=${date}&voice=1`, Mic, 'Voice log'], [`/add?date=${date}`, Pencil, 'Manual log'], [`/snap${date !== todayKey() ? `?date=${date}` : ''}`, Camera, 'Scan food']] as const).map(([to, Icon, l], i) => (
            <Link key={l} to={to} className={cx('flex h-12 items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl px-1 transition active:scale-95', i === 0 ? 'bg-primary text-on-primary' : 'bg-surface')}><Icon size={17} className="hidden shrink-0 min-[350px]:block" /> {l}</Link>
          ))}
        </div>
      )}
      {view === 'day' ? <DayDiary date={date} setDate={(d) => go({ date: d })} back={back} onBack={() => back && go({ view: back, back: null })} />
        : view === 'calendar' ? <><MonthCalendar date={date} onOpen={(d) => open(d, 'calendar')} /><EverythingElse /></>
        : view === 'days' ? <Days query={q} onOpen={(d) => open(d, 'days')} />
        : <Photos onOpen={(d) => open(d, 'photos')} />}
    </div>
  );
}

const BACK_LABEL: Partial<Record<View, string>> = { calendar: 'Back to calendar', days: 'Back to all days', photos: 'Back to photos' };

/**
 * One day of eating, meal by meal: every food with its amount, calories and macros; the day's
 * totals against targets (only food eaten counts; planned food is shown apart); photos from that
 * day; and every action in place: add, edit, delete, copy or move a food, a whole meal, or a
 * selection, confirm planned meals, and mark the day as fully logged.
 */
/** Nutrients the Diary's top tiles can show. */
const TILE: Record<string, [string, string]> = {
  kcal: ['Calories', 'kcal'], protein: ['Protein', 'g'], carbs: ['Carbohydrates', 'g'], fat: ['Fat', 'g'], fiber: ['Fibre', 'g'],
  ...Object.fromEntries(Object.entries(NUTRIENTS).map(([k, v]) => [k, [v.label, v.unit]])),
};

function DayDiary({ date, setDate, back, onBack }: { date: string; setDate: (d: string) => void; back: View | null; onBack: () => void }) {
  const today = todayKey();
  const all = useStore((s) => s.entries);
  const profile = useStore((s) => s.profile);
  const goalHistory = useStore((s) => s.goalHistory);
  const settings = useStore((s) => s.settings);
  const updateSettings = useStore((s) => s.updateSettings);
  const progressPhotos = useStore((s) => s.progressPhotos);
  const tracking = settings.tracking ?? 'detailed';
  const compact = !!settings.diaryCompact;
  const meals = useMealOptions();
  const lookup = useFoodLookup();
  const [editing, setEditing] = useState<LogEntry | null>(null);
  const [checking, setChecking] = useState<LogEntry | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [dayMenu, setDayMenu] = useState(false);
  const [trash, setTrash] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [closed, setClosed] = useState<string[]>([]);
  const [mealMenu, setMealMenu] = useState<{ meal: Meal; label: string } | null>(null);
  const [sources, setSources] = useState<string | null>(null);
  const [sectionsOpen, setSectionsOpen] = useState(false);
  const [addingMeal, setAddingMeal] = useState(false);
  const navigate = useNavigate();
  const [mealNutrients, setMealNutrients] = useState<{ label: string; list: LogEntry[] } | null>(null);
  const priority = usePriorityNutrients();
  const homeExtras = (settings.homeNutrients ?? ['iron', 'fiber']).filter((k) => !['protein', 'carbs', 'fat'].includes(k)).slice(0, 4);
  // Only the person's own picks are marked; protein, carbs and fat are always there anyway.
  const mine = [...new Set([...homeExtras, ...priority])].filter((k) => !['protein', 'carbs', 'fat'].includes(k));
  const waterMl = useStore((s) => s.water?.[date] ?? 0);
  const [focusParams] = useSearchParams();
  const focusNutrients = focusParams.get('focus') === 'nutrients';
  useEffect(() => {
    if (!focusNutrients) return;
    const t = setTimeout(() => document.querySelector('[data-testid="day-nutrients"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
    return () => clearTimeout(t);
  }, [focusNutrients, date]);
  const [target, setTarget] = useState<{ kind: 'copy' | 'move'; list: LogEntry[]; meal?: Meal } | null>(null);
  // Copy a meal or the whole day to several dates at once (each food keeps its meal unless one is given).
  const [repeat, setRepeat] = useState<{ list: LogEntry[]; meal?: Meal; title: string } | null>(null);
  useEffect(() => { setPicked([]); setSelecting(false); }, [date]);
  const entries = useMemo(() => all.filter((e) => e.date === date), [all, date]);
  // Drag food by its handle to another meal, or up/down into the order it was eaten.
  const updateEntryPos = useStore((s) => s.updateEntry);
  const [drag, setDrag] = useState<{ id: string; label: string; y: number; dy: number; left: number; width: number; over?: { meal: Meal; before?: string } } | null>(null);
  const dragRef = useRef(drag);
  dragRef.current = drag;
  const inOrder = (a: LogEntry, b: LogEntry) => (a.pos ?? 1e9) - (b.pos ?? 1e9) || (a.time && b.time ? a.time.localeCompare(b.time) : 0) || a.loggedAt - b.loggedAt;
  const dragTarget = (x: number, y: number) => {
    for (const el of document.elementsFromPoint(x, y)) {
      const sec = (el as HTMLElement).closest?.('[data-drop-meal]') as HTMLElement | null;
      if (!sec) continue;
      const meal = sec.dataset.dropMeal as Meal;
      const rows = [...sec.querySelectorAll<HTMLElement>('[data-entry-id]')].filter((r) => r.dataset.entryId !== dragRef.current?.id);
      const next = rows.find((r) => { const b = r.getBoundingClientRect(); return y < b.top + b.height / 2; });
      return { meal, before: next?.dataset.entryId };
    }
    return undefined;
  };
  const startDrag = (e: React.PointerEvent<HTMLElement>, entry: LogEntry) => {
    e.preventDefault();
    e.stopPropagation();
    const row = e.currentTarget.closest('[data-entry-id]') as HTMLElement;
    const r = row.getBoundingClientRect();
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* not supported */ }
    haptic();
    setDrag({ id: entry.id, label: splitName(entry.food.name).title, y: r.top, dy: 0, left: r.left, width: r.width, over: { meal: entry.meal } });
    (e.currentTarget as HTMLElement).dataset.y0 = String(e.clientY);
  };
  const moveDrag = (e: React.PointerEvent<HTMLElement>) => {
    const d = dragRef.current; if (!d) return;
    const y0 = Number(e.currentTarget.dataset.y0 ?? e.clientY);
    if (e.clientY < 90) window.scrollBy(0, -14); else if (e.clientY > window.innerHeight - 150) window.scrollBy(0, 14);
    setDrag({ ...d, dy: e.clientY - y0, over: dragTarget(e.clientX, e.clientY) ?? d.over });
  };
  const endDrag = () => {
    const d = dragRef.current; setDrag(null);
    if (!d?.over) return;
    const entry = entries.find((x) => x.id === d.id); if (!entry) return;
    const list = entries.filter((x) => x.meal === d.over!.meal && !x.planned && !x.skipped && x.id !== d.id).sort(inOrder);
    const at = d.over.before ? list.findIndex((x) => x.id === d.over!.before) : -1;
    list.splice(at < 0 ? list.length : at, 0, entry);
    list.forEach((x, i) => {
      const patch: { pos?: number; meal?: Meal } = {};
      if (x.pos !== i) patch.pos = i;
      if (x.id === d.id && x.meal !== d.over!.meal) patch.meal = d.over!.meal;
      if (Object.keys(patch).length) updateEntryPos(x.id, patch);
    });
    if (entry.meal !== d.over.meal) toast(`Moved to ${mealLabel(d.over.meal)}`);
  };
  const foodRow = (e: LogEntry, meal: Meal) => (
                  <div key={e.id} data-entry-id={e.id} className={cx('relative flex items-center', drag?.id === e.id && 'opacity-30')}>
                    {drag?.over?.meal === meal && drag.over.before === e.id && drag.id !== e.id && <span className="pointer-events-none absolute inset-x-2 -top-px h-0.5 rounded bg-accent" />}
                    {!selecting && (
                      <button className="grid h-10 w-6 shrink-0 cursor-grab touch-none place-items-center text-dim" aria-label={`Drag ${splitName(e.food.name).title} to another meal or place`} data-testid="drag-handle"
                        onPointerDown={(ev) => startDrag(ev, e)} onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={() => setDrag(null)}>
                        <GripVertical size={16} />
                      </button>
                    )}
                    <div className="min-w-0 flex-1">
                      <EntryRow entry={e} compact={compact}
                        selected={picked.includes(e.id)} onSelect={selecting ? () => setPicked((p) => (p.includes(e.id) ? p.filter((x) => x !== e.id) : [...p, e.id])) : undefined}
                        onClick={() => setEditing(e)} />
                    </div>
                  </div>
  );
  const planRow = (e: LogEntry) => e.planned ? (
                <div key={e.id}>
                  <EntryRow entry={e} compact={compact} onClick={() => (e.skipped ? setEditing(e) : setChecking(e))} />
                  {!e.skipped && date <= today && (
                    <div className="flex flex-wrap gap-1.5 px-3 pb-2">
                      <button onClick={() => confirmAllPlanned([e])} className="chip !h-8 !px-3 text-[13px]" data-testid="plan-mark-eaten"><CheckCircle2 size={14} /> Mark as eaten</button>
                      <button onClick={() => setChecking(e)} className="chip !h-8 !px-3 text-[13px]" data-testid="plan-other-amount">Different amount</button>
                      <button onClick={() => skipAllPlanned([e])} className="chip !h-8 !px-3 text-[13px]" data-testid="plan-skip"><XCircle size={14} /> Skipped</button>
                    </div>
                  )}
                </div>
              ) : (
                <button key={e.id} onClick={() => setEditing(e)} className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-[14px]" data-testid="plan-done-row">
                  <CheckCircle2 size={16} className="shrink-0 text-accent" />
                  <span className="min-w-0 flex-1 truncate">{splitName(e.food.name).title}</span>
                  <span className="num shrink-0 text-silver">eaten {fmt(e.grams)} g{Math.round(e.planGrams!) !== Math.round(e.grams) ? ` (planned ${fmt(e.planGrams!)} g)` : ''}</span>
                </button>
              );
  const eaten = eatenOf(entries);
  const planned = entries.filter((e) => e.planned && !e.skipped);
  const totals = sumEntries(eaten);
  const plannedKcal = sumEntries(planned.map((e) => ({ ...e, planned: false }))).kcal;
  const done = !!settings.daysDone?.[date];
  const status = dayStatus(entries, done);
  const goal = goalOn(date, goalHistory, profile);
  const burned = useStore((s) => s.exercises.filter((e) => e.date === date).reduce((a, e) => a + e.kcal, 0));
  const targets = adjustTargets(profile ? dailyTargets(profile, goal) : null, settings, date, burned);
  const detailed = tracking === 'detailed';
  const tiles = (settings.diaryNutrients?.length ? settings.diaryNutrients : detailed ? ['kcal', 'protein', 'carbs', 'fat'] : ['kcal', 'protein']);
  const ownSections = !!settings.mealSetup?.order?.length && !settings.mealSetup.quick;
  const skippedList = entries.filter((e) => e.skipped);
  const fromPlan = entries.filter((e) => !e.planned && e.planGrams != null);
  const planList = entries.filter((e) => e.planned || e.skipped || e.planGrams != null);
  const shown = ownSections ? meals : meals.filter((m) => m.value === 'breakfast' || m.value === 'lunch' || m.value === 'dinner' || entries.some((e) => e.meal === m.value) || m.value.startsWith('snack') || isCustomMeal(m.value) || !!m.time);
  const extra = [...new Set(entries.map((e) => e.meal))].filter((m) => !shown.some((x) => x.value === m));
  const mealOrder = [...shown, ...extra.map((m) => ({ value: m, label: mealLabel(m), time: undefined as string | undefined }))];
  const photos = entries.filter((e) => e.photoId);
  const progress = progressPhotos.filter((p) => p.date === date);
  const pickedList = entries.filter((e) => picked.includes(e.id));
  const toggleDone = () => { haptic(); updateSettings({ daysDone: { ...(settings.daysDone ?? {}), [date]: !done } }); };
  const stat = (label: string, v: number, t?: number, unit = 'g') => (
    <div className="rounded-2xl bg-raised px-3 py-2">
      <p className="text-[13px] font-semibold text-silver">{label}</p>
      <p className="num text-[17px] font-bold leading-tight">{fmt(v)}<span className="text-[13px] font-semibold text-silver">{t ? ` / ${fmt(t)}` : ''} {unit}</span></p>
      {t ? <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (v / t) * 100)}%` }} /></div> : null}
    </div>
  );
  return (
    <div data-testid="day-diary" data-date={date}>
      {back && BACK_LABEL[back] && <button onClick={onBack} className="mb-2 flex items-center gap-1.5 text-[14px] font-semibold text-accent" data-testid="diary-back"><ArrowLeft size={16} /> {BACK_LABEL[back]}</button>}
      <div className="mb-3 flex items-center gap-2">
        <button onClick={() => setDate(addDays(date, -1))} className="grid h-10 w-10 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }} aria-label="Previous day"><ChevronLeft size={18} /></button>
        <label className="relative flex-1 text-center">
          <span className="block text-[17px] font-bold">{relativeDay(date)}</span>
          <span className="block text-xs text-silver" data-testid="day-full-date">{fromKey(date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} className="absolute inset-0 opacity-0" aria-label="Pick a date" />
        </label>
        <button onClick={() => setDate(addDays(date, 1))} className="grid h-10 w-10 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }} aria-label="Next day"><ChevronRight size={18} /></button>
      </div>
      {date !== today && <button onClick={() => setDate(today)} className="mb-3 w-full text-sm font-semibold text-accent">Back to today</button>}

      <div className="card p-3">
        <div className="grid grid-cols-2 gap-2">
          {tiles.map((k) => { const info = TILE[k]; if (!info) return null; const t = k === 'kcal' ? targets?.kcal : k === 'protein' ? goal : k === 'carbs' ? targets?.carbs : k === 'fat' ? targets?.fat : k === 'fiber' ? targets?.fiber : undefined; return <button key={k} onClick={() => setSources(k)} className="text-left" aria-label={`${info[0]}: where it came from`}>{stat(info[0], (totals as unknown as Record<string, number>)[k] ?? 0, t, info[1])}</button>; })}
        </div>
        {planned.length > 0 && <p className="mt-2 px-1 text-[13px] text-silver" data-testid="planned-note">Planned, not counted yet: <span className="num font-semibold text-ink">{fmt(plannedKcal)} kcal</span> in {planned.length} item{planned.length === 1 ? '' : 's'}. See Planned below.</p>}
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {date <= today && eaten.length > 0
            ? <button onClick={toggleDone} aria-pressed={done} className={cx('chip', done && 'chip-on')} data-testid="day-done"><CheckCircle2 size={16} /> {done ? 'Day complete' : 'Mark day complete'}</button>
            : <StatusPill status={status} />}
          <span className="ml-auto flex items-center gap-1.5">
            {selecting && <button onClick={() => { setSelecting(false); setPicked([]); }} className="chip chip-on" data-testid="diary-select-done">Done</button>}
            <button onClick={() => { haptic(); setDayMenu(true); }} className="chip" data-testid="day-menu"><MoreHorizontal size={17} /> More</button>
          </span>
        </div>
      </div>

      {entries.length === 0 && (
        <div className="card mt-3 p-4 text-[14px] text-silver" data-testid="day-empty">
          <p className="font-semibold text-ink">{date > today ? 'Nothing planned for this day yet.' : 'Nothing logged for this day.'}</p>
          <p className="mt-0.5">{date > today ? 'Meals you plan in Week Plan show up here.' : 'Add food above. Empty days aren’t counted.'}</p>
          {date > today && <Link to="/coach?view=plan&sub=week" className="mt-2 inline-block font-semibold text-accent" data-testid="day-open-plan">Open Week Plan</Link>}
        </div>
      )}

      {date <= today && <p className="mb-1 mt-4 px-1 text-[13px] font-semibold uppercase tracking-wide text-silver" data-testid="day-consumed">Eaten</p>}
      <div className={cx(date <= today ? 'mt-1' : 'mt-3', compact ? 'space-y-2' : 'space-y-3')}>
        {date <= today && mealOrder.map((m) => {
          const list = entries.filter((e) => e.meal === m.value && !e.planned && !e.skipped).sort(inOrder);
          const anyOfMeal = entries.some((e) => e.meal === m.value);
          const t = sumEntries(list);
          const isClosed = closed.includes(m.value);
          return (
            <section key={m.value} className={cx('card p-2 transition', drag?.over?.meal === m.value && 'ring-2 ring-accent/60')} data-testid={`meal-${m.value}`} data-drop-meal={m.value}>
              <div className="flex items-center justify-between gap-2 px-2 pt-1">
                <button onClick={() => setClosed((c) => (c.includes(m.value) ? c.filter((x) => x !== m.value) : [...c, m.value]))} className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left" aria-expanded={!isClosed}>
                  <ChevronDown size={16} className={cx('shrink-0 text-dim transition', isClosed && '-rotate-90')} />
                  <span className="min-w-0">
                    <span className="block text-[17px] font-bold">{m.label}{list.length > 0 && <span className="ml-1.5 text-[13px] font-medium text-dim">{list.length}</span>}{m.time && <span className="ml-1.5 text-[13px] font-medium text-dim">· {clock(m.time)}</span>}</span>
                    {list.length > 0 && <span className="num block text-xs text-silver" data-testid="meal-macros">{[`${fmt(t.kcal)} kcal`, `${fmt(t.protein)} g protein`, detailed ? `${fmt(t.carbs)} g carbs · ${fmt(t.fat)} g fat` : ''].filter(Boolean).join(' · ')}</span>}
                  </span>
                </button>
                <div className="flex items-center gap-1.5">
                  {list.length === 0 && !drag && <span className="pr-1 text-[13px] text-dim">Nothing yet</span>}
                  {date !== today && list.some((e) => !e.planned) && !compact && (
                    <button onClick={() => copyTo(list.filter((e) => !e.planned), today, m.value)} className="chip !h-9 !px-3 text-[13px]" aria-label={`Copy ${m.label} to today`}><Copy size={14} /> Copy to today</button>
                  )}
                  {anyOfMeal && <button onClick={() => setMealMenu({ meal: m.value, label: m.label })} className="grid h-9 w-9 place-items-center rounded-full bg-raised" aria-label={`${m.label} options`} data-testid="meal-menu"><MoreHorizontal size={17} /></button>}
                </div>
              </div>
              {!isClosed && (list.length === 0
                ? drag && <p className="px-3 py-3 text-sm text-dim">Drop here</p>
                : diaryBlocks(list).map((b) => (b.kind === 'food' ? foodRow(b.entry, m.value) : (
                  <div key={b.plate.id} data-entry-id={b.entries[0].id}>
                    <PlateRow plate={b.plate} entries={b.entries} compact={compact} open={selecting}>{b.entries.map((e) => foodRow(e, m.value))}</PlateRow>
                  </div>
                ))))}
              {!isClosed && list.length > 0 && !selecting && !drag && <div className="px-2 pb-1 pt-1.5"><DayNote noteKey={`${date}|${m.value}`} label="Add a note" placeholder={`How was ${m.label.toLowerCase()}?`} /></div>}
              {!isClosed && list.length > 0 && drag?.over?.meal === m.value && !drag.over.before && <span className="mx-2 block h-0.5 rounded bg-accent" />}
            </section>
          );
        })}
      </div>

      {drag && (
        <div className="pointer-events-none fixed z-[60] flex items-center gap-2 rounded-2xl bg-surface px-3 py-3 text-[15px] font-semibold ring-2 ring-accent" style={{ top: drag.y + drag.dy, left: drag.left, width: drag.width, boxShadow: 'var(--shadow)' }} data-testid="drag-ghost">
          <GripVertical size={16} className="text-accent" /> <span className="truncate">{drag.label}</span>
          {drag.over && <span className="ml-auto shrink-0 text-[13px] font-medium text-accent">→ {mealLabel(drag.over.meal)}</span>}
        </div>
      )}
      {planList.length > 0 && (
        <section className="card mt-3 p-2" data-testid="day-planned">
          <div className="flex items-center justify-between gap-2 px-2 pt-1">
            <div className="min-w-0">
              <p className="text-[17px] font-bold">Planned</p>
              <p className="num text-xs text-silver" data-testid="planned-status">{planned.length} to eat · {fromPlan.length} eaten · {skippedList.length} skipped{planned.length ? ` · ${fmt(plannedKcal)} kcal not counted yet` : ''}</p>
            </div>
            {date <= today && planned.length > 1 && <button onClick={() => confirmAllPlanned(planned)} className="chip !h-9 shrink-0 !px-3 text-[13px]" data-testid="day-ate-all"><CheckCircle2 size={14} /> Ate all</button>}
          </div>
          {mealOrder.filter((m) => planList.some((e) => e.meal === m.value)).map((m) => (
            <div key={m.value} data-testid={`planned-${m.value}`}>
              <p className="px-3 pt-2 text-[13px] font-semibold text-silver">{m.label}</p>
              {planBlocks(planList.filter((e) => e.meal === m.value)).map((x) => x.kind === 'plate' ? (
                <div key={x.plate.id} data-testid="planned-plate">
                  <PlateRow plate={x.plate} entries={x.entries} compact={compact}>{x.entries.map((e) => <EntryRow key={e.id} entry={e} compact={compact} onClick={() => setChecking(e)} />)}</PlateRow>
                  {date <= today && (
                    <div className="flex flex-wrap gap-1.5 px-3 pb-2">
                      <button onClick={() => confirmAllPlanned(x.entries)} className="chip !h-8 !px-3 text-[13px]"><CheckCircle2 size={14} /> Mark as eaten</button>
                      <button onClick={() => skipAllPlanned(x.entries)} className="chip !h-8 !px-3 text-[13px]"><XCircle size={14} /> Skipped</button>
                    </div>
                  )}
                </div>
              ) : planRow(x.entry))}
            </div>
          ))}
        </section>
      )}
      <div className="mt-3 flex gap-2">
        <button onClick={() => { haptic(); setAddingMeal(true); }} className="flex flex-1 items-center justify-center gap-1.5 rounded-2xl border border-dashed border-line py-3 text-[14px] font-semibold text-accent" data-testid="diary-add-meal"><Plus size={16} /> Add custom meal</button>
        <button onClick={() => setSectionsOpen(true)} className="rounded-2xl border border-line px-4 py-3 text-[14px] font-semibold text-silver" data-testid="edit-sections">Edit meals</button>
      </div>

      <section className="card mt-3 p-3"><DayNote noteKey={date} label="Add a note for this day" placeholder="How you felt, what you’d change, anything to remember…" /></section>

      {(photos.length > 0 || progress.length > 0) && (
        <section className="mt-4" data-testid="day-photos">
          <p className="mb-2 px-1 text-[14px] font-semibold text-silver">Photos from this day</p>
          <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
            {photos.map((e) => <DayPhoto key={e.id} photoId={e.photoId!} label={mealLabel(e.meal)} onClick={() => setEditing(e)} />)}
            {progress.map((p) => <Link key={p.id} to="/insights" className="shrink-0"><DayPhoto photoId={p.photoId} label="Progress" /></Link>)}
          </div>
        </section>
      )}
      {date <= today && (
        <div className="mt-5 space-y-3" data-testid="day-more">
          <DaySection id="nutrients" title="All nutrients" forceOpen={focusNutrients}>
            {eaten.length === 0
              ? <p className="mt-2 px-1 text-[14px] text-silver">Log food for this day to see every vitamin, mineral and more.</p>
              : <div className="mt-2"><NutrientBreakdown values={knownTotals(totals, eaten)} incomplete={totals.incomplete} highlight={mine}
                  water={{ ml: waterMl, goal: waterGoal(profile?.bodyWeightKg, settings.waterGoalMl) }}
                  macros={[
                    { key: 'kcal', label: 'Calories', value: totals.kcal, target: targets?.kcal, unit: 'kcal', incomplete: totals.incomplete.kcal },
                    { key: 'protein', label: 'Protein', value: totals.protein, target: goal || undefined, unit: 'g' },
                    { key: 'carbs', label: 'Carbohydrates', value: totals.carbs, target: targets?.carbs, unit: 'g', incomplete: totals.incomplete.carbs },
                    { key: 'netCarbs', label: 'Net carbs', value: Math.max(0, totals.carbs - totals.fiber), unit: 'g', incomplete: totals.incomplete.carbs || totals.incomplete.fiber },
                    { key: 'fat', label: 'Total fat', value: totals.fat, target: targets?.fat, unit: 'g', incomplete: totals.incomplete.fat },
                    { key: 'fiber', label: 'Fibre', value: totals.fiber, target: targets?.fiber, unit: 'g', incomplete: totals.incomplete.fiber },
                  ]} /></div>}
          </DaySection>
          <DaySection id="activity" title="Activity & workouts"><ActivitySummary date={date} title={date === today ? 'Today’s activity' : 'Activity'} /><ExerciseList date={date} /></DaySection>
          <DaySection id="water" title="Water & sleep"><WaterCard date={date} /><SleepCard date={date} /></DaySection>
        </div>
      )}

      {selecting && (
        <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+9.25rem)] z-30 px-4" data-testid="select-bar">
          <div className="mx-auto flex max-w-lg items-center gap-2 rounded-full bg-surface p-2 pl-4" style={{ boxShadow: 'var(--shadow)' }}>
            <span className="flex-1 text-[14px] font-semibold">{picked.length} selected</span>
            <button disabled={!picked.length} onClick={() => setTarget({ kind: 'copy', list: pickedList })} className="chip !h-9 text-[13px] disabled:opacity-40" data-testid="select-copy"><Copy size={14} /> Copy</button>
            <button disabled={!picked.length} onClick={() => setTarget({ kind: 'move', list: pickedList })} className="chip !h-9 text-[13px] disabled:opacity-40" data-testid="select-move"><MoveRight size={14} /> Move</button>
            <button disabled={!picked.length} onClick={() => { if (removeAll(pickedList, picked.length === 1 ? splitName(pickedList[0].food.name).title : `${picked.length} items`)) { setPicked([]); setSelecting(false); } }} className="chip !h-9 text-[13px] text-danger disabled:opacity-40" data-testid="select-delete"><Trash2 size={14} /></button>
          </div>
        </div>
      )}

      <Sheet open={dayMenu} onClose={() => setDayMenu(false)} title="This day">
        <div className="card divide-y divide-line px-4" data-testid="day-menu-sheet">
          {([
            [BarChart3, 'Where your nutrients came from', () => setSources(tiles[0] ?? 'protein'), 'diary-sources'],
            ...(entries.some((e) => !e.skipped) ? [[CopyPlus, 'Copy this day to…', () => { const src = entries.filter((e) => !e.skipped && (date > today ? e.planned : !e.planned)); if (!src.length) { toast('Nothing to copy yet'); return; } setRepeat({ list: src, title: 'Copy this whole day to…' }); }, 'day-copy']] : []),
            ...(entries.length > 0 ? [[ListChecks, 'Select foods to move or delete', () => { setSelecting(true); setPicked([]); }, 'diary-select']] : []),
            [ArchiveRestore, 'Recently deleted', () => setTrash(true), 'recently-deleted'],
            [Rows3, compact ? 'Show full rows' : 'Show smaller rows', () => updateSettings({ diaryCompact: !compact }), 'diary-compact'],
          ] as [typeof Rows3, string, () => void, string][]).map(([Icon, label, run, id]) => (
            <button key={id} onClick={() => { haptic(); setDayMenu(false); run(); }} className="flex min-h-14 w-full items-center gap-3 text-left text-[15px] font-semibold" data-testid={id}><Icon size={19} className="shrink-0 text-accent" /> {label}</button>
          ))}
        </div>
      </Sheet>
      <RecentlyDeleted open={trash} onClose={() => setTrash(false)} />
      <Sheet open={!!mealMenu} onClose={() => setMealMenu(null)} title={mealMenu?.label ?? ''}>
        {mealMenu && (() => {
          const list = entries.filter((e) => e.meal === mealMenu.meal);
          const item = (icon: React.ReactNode, label: string, run: () => void, id?: string, danger?: boolean) => (
            <button onClick={() => { setMealMenu(null); run(); }} className={cx('flex w-full items-center gap-3 rounded-2xl px-4 py-3.5 text-left text-[15px] font-semibold active:bg-raised', danger && 'text-danger')} data-testid={id}>{icon}{label}</button>
          );
          return (
            <div className="px-3 pb-2">
              {date !== today && list.some((e) => !e.planned) && item(<Copy size={18} />, 'Copy to today', () => copyTo(list.filter((e) => !e.planned), today, mealMenu.meal), 'meal-copy-today')}
              {item(<Copy size={18} />, 'Copy meal to another day…', () => setTarget({ kind: 'copy', list, meal: mealMenu.meal }), 'meal-copy')}
              {date <= today && list.some((e) => !e.planned && !e.skipped) && item(<CopyPlus size={18} />, `Duplicate (add this ${mealMenu.label.toLowerCase()} again)`, () => copyTo(list.filter((e) => !e.planned && !e.skipped), date, mealMenu.meal), 'meal-duplicate')}
              {item(<Repeat size={18} />, 'Repeat on several days…', () => setRepeat({ list: list.filter((e) => !e.skipped), meal: mealMenu.meal, title: `Repeat ${mealMenu.label.toLowerCase()} on…` }), 'meal-repeat')}
              {item(<MoveRight size={18} />, 'Move meal to another day or meal…', () => setTarget({ kind: 'move', list, meal: mealMenu.meal }), 'meal-move')}
              {date <= today && list.some((e) => e.planned && !e.skipped) && item(<CheckCircle2 size={18} />, 'Ate all planned food in this meal', () => confirmAllPlanned(list), 'meal-ate-all')}
              {list.some((e) => e.planned && !e.skipped) && item(<XCircle size={18} />, 'Skipped this meal (planned food not eaten)', () => skipAllPlanned(list), 'meal-skip')}
              {list.some((e) => !isPhotoOnly(e)) && item(<BookOpen size={18} />, 'Save as recipe', () => navigate(`/recipe?entries=${list.filter((e) => !isPhotoOnly(e)).map((e) => e.id).join(',')}&name=${encodeURIComponent(`My ${mealMenu.label.toLowerCase()}`)}`), 'meal-save-recipe')}
              {list.length > 0 && item(<Bookmark size={18} />, 'Save as a meal to reuse', () => { const name = prompt('Name this meal', `My ${mealMenu.label.toLowerCase()}`); if (!name?.trim()) return; useStore.getState().saveMeal(name.trim().slice(0, 60), list); toast('Saved — find it under Saved meals when you add food'); }, 'meal-save')}
              {list.some((e) => !e.planned) && item(<BarChart3 size={18} />, 'Nutrients in this meal', () => setMealNutrients({ label: mealMenu.label, list }), 'meal-nutrients')}
              {item(<ListChecks size={18} />, 'Select foods', () => { setSelecting(true); setPicked(list.map((e) => e.id)); })}
              {item(<Trash2 size={18} />, `Delete whole ${mealMenu.label.toLowerCase()}`, () => removeAll(list, mealMenu.label), 'meal-delete', true)}
            </div>
          );
        })()}
      </Sheet>
      <RepeatSheet open={!!repeat} title={repeat?.title ?? ''} from={date} count={repeat?.list.length ?? 0} onClose={() => setRepeat(null)}
        onConfirm={(days) => { if (!repeat) return; for (const d of days) copyTo(repeat.list, d, repeat.meal); if (days.length > 1) toast(`Copied to ${days.length} days`); setRepeat(null); }} />
      <MealDateSheet open={!!target} onClose={() => setTarget(null)} anyDay date={target?.kind === 'copy' ? (date === today ? addDays(today, 1) : today) : date} meal={target?.meal}
        title={target?.kind === 'move' ? 'Move to' : 'Copy to'} cta={target?.kind === 'move' ? 'Move here' : 'Copy here'}
        onConfirm={(meal, d) => { if (!target) return; if (target.kind === 'copy') copyTo(target.list, d, meal); else moveTo(target.list, d, meal); setTarget(null); setPicked([]); setSelecting(false); }}>
        {target && <p className="mb-3 text-[14px] text-silver">{target.list.length} item{target.list.length === 1 ? '' : 's'}: {[...new Set(target.list.map((e) => splitName(e.food.name).title))].slice(0, 4).join(', ')}{target.kind === 'copy' ? '. Food copied to a future day is added as planned.' : ''}</p>}
      </MealDateSheet>
      <FoodSheet food={editing ? entryAsFood(editing, lookup) : null} entry={editing ?? undefined} date={date} onClose={() => setEditing(null)} />
      <PlanCheckSheet entry={checking} onClose={() => setChecking(null)} />
      <AddMealSheet open={addingMeal} onClose={() => setAddingMeal(false)} />
      <MealSectionsSheet open={sectionsOpen} onClose={() => setSectionsOpen(false)} />
      <Sheet open={!!sources} onClose={() => setSources(null)} title="Your day's nutrients">
        {sources && (
          <div className="space-y-5 pb-2">
            <NutrientSources entries={entries} initial={sources as keyof Per100} />
            <div data-testid="tile-picker">
              <p className="text-[15px] font-bold">Show at the top of the Diary</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {Object.entries(TILE).map(([k, [label]]) => { const on = tiles.includes(k); return <button key={k} aria-pressed={on} onClick={() => { const next = on ? tiles.filter((x) => x !== k) : [...tiles, k]; if (next.length) updateSettings({ diaryNutrients: next }); }} className={cx('chip !h-9 text-[13px]', on && 'chip-on')}>{label}</button>; })}
              </div>
            </div>
          </div>
        )}
      </Sheet>
      <Sheet open={!!mealNutrients} onClose={() => setMealNutrients(null)} title={mealNutrients ? `Nutrients in ${mealNutrients.label.toLowerCase()}` : ''}>
        {mealNutrients && (() => { const t = sumEntries(eatenOf(mealNutrients.list)); return (
          <div className="space-y-4 pb-2" data-testid="meal-nutrients-sheet">
            <div className="grid grid-cols-2 gap-2">{stat('Calories', t.kcal, undefined, 'kcal')}{stat('Protein', t.protein)}{stat('Carbs', t.carbs)}{stat('Fat', t.fat)}</div>
            <NutrientList values={knownTotals(t, eatenOf(mealNutrients.list))} incomplete={t.incomplete} />
            <NutrientSources entries={mealNutrients.list} title="Which food gave what" />
          </div>
        ); })()}
      </Sheet>
    </div>
  );
}

function StatusPill({ status }: { status: DayStatus }) {
  return (
    <span className={cx('inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold', status === 'complete' ? 'bg-good/15 text-good' : 'bg-raised text-silver')} data-testid="day-status">
      <span className={cx('h-2 w-2 rounded-full', status === 'complete' ? 'bg-good' : status === 'partial' ? 'border-2 border-ink' : status === 'planned' ? 'bg-warn' : 'border border-dim')} aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  );
}

function DayPhoto({ photoId, label, onClick }: { photoId: string; label: string; onClick?: () => void }) {
  const url = usePhotoUrl(photoId);
  const inner = (
    <span className="relative block h-24 w-20 overflow-hidden rounded-2xl bg-raised">
      {url && <img src={url} alt="" className="h-full w-full object-cover" />}
      <span className="absolute inset-x-1 bottom-1 truncate rounded-full bg-black/50 px-1.5 text-center text-[12px] font-semibold text-white">{label}</span>
    </span>
  );
  return onClick ? <button onClick={onClick} className="shrink-0" aria-label={`${label} photo`}>{inner}</button> : inner;
}

/**
 * The month at a glance. Each day's ring is protein against the goal; under it, small marks show
 * whether food was logged (solid: complete, outline: partly), meals are planned (pink) or photos
 * were added (accent). Tap any day to open that exact day's diary.
 */
function MonthCalendar({ date, onOpen }: { date: string; onOpen: (d: string) => void }) {
  const entries = useStore((s) => s.entries);
  const goalHistory = useStore((s) => s.goalHistory);
  const profile = useStore((s) => s.profile);
  const daysDone = useStore((s) => s.settings.daysDone);
  const progressPhotos = useStore((s) => s.progressPhotos);
  const today = todayKey();
  const [month, setMonth] = useState(() => { const d = fromKey(date); return new Date(d.getFullYear(), d.getMonth(), 1); });
  const byDay = useMemo(() => {
    const m = new Map<string, LogEntry[]>();
    for (const e of entries) m.set(e.date, [...(m.get(e.date) ?? []), e]);
    return m;
  }, [entries]);
  const photoDays = useMemo(() => new Set([...entries.filter((e) => e.photoId).map((e) => e.date), ...progressPhotos.map((p) => p.date)]), [entries, progressPhotos]);
  const first = toKey(month);
  const lead = (month.getDay() + 6) % 7; // Monday first
  const daysIn = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(lead).fill(null), ...Array.from({ length: daysIn }, (_, i) => addDays(first, i))];
  const shift = (n: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + n, 1));
  const inMonth = cells.filter((d): d is string => !!d && d <= today);
  const counts = inMonth.reduce((a, d) => { const s = dayStatus(byDay.get(d) ?? [], daysDone?.[d]); a[s] = (a[s] ?? 0) + 1; return a; }, {} as Partial<Record<DayStatus, number>>);
  const thisMonth = toKey(new Date(fromKey(today).getFullYear(), fromKey(today).getMonth(), 1)) === first;
  return (
    <section className="card p-4" data-testid="month-calendar">
      <div className="mb-3 flex items-center justify-between gap-2">
        <button onClick={() => shift(-1)} className="grid h-10 w-10 place-items-center rounded-full bg-raised" aria-label="Previous month"><ChevronLeft size={18} /></button>
        <p className="flex-1 text-center text-[17px] font-bold">{month.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
        {!thisMonth && <button onClick={() => { const d = fromKey(today); setMonth(new Date(d.getFullYear(), d.getMonth(), 1)); }} className="chip !h-9 !px-3 text-[13px]">Today</button>}
        <button onClick={() => shift(1)} className="grid h-10 w-10 place-items-center rounded-full bg-raised" aria-label="Next month"><ChevronRight size={18} /></button>
      </div>
      <div className="grid grid-cols-7 gap-y-2 text-center">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => <span key={i} className="text-[13px] font-semibold text-dim">{d}</span>)}
        {cells.map((d, i) => {
          if (!d) return <span key={`x${i}`} />;
          const list = byDay.get(d) ?? [];
          const eaten = eatenOf(list);
          const g = goalOn(d, goalHistory, profile);
          const v = g ? sumEntries(eaten).protein / g : 0;
          const future = d > today;
          const status = dayStatus(list, daysDone?.[d]);
          const planned = list.some((e) => e.planned && !e.skipped);
          const isToday = d === today;
          const kcal = eaten.length ? sumEntries(eaten).kcal : null;
          return (
            <button key={d} onClick={() => onOpen(d)} className="relative mx-auto grid place-items-center pb-2" data-testid="cal-day" data-date={d}
              aria-label={`${formatDay(d, { weekday: 'long', day: 'numeric', month: 'long' })}${isToday ? ' (today)' : ''}: ${STATUS_LABEL[status]}${kcal != null ? `, ${Math.round(kcal)} kcal` : ''}${planned ? ', meals planned' : ''}${photoDays.has(d) ? ', photos' : ''}`}>
              <Ring value={future ? 0 : v} size={40} stroke={3} dashed={future || !eaten.length} color={v >= 1 ? 'accent' : 'ink'} track="line">
                <span className={cx('num grid h-[30px] w-[30px] place-items-center rounded-full text-[14px] font-bold', isToday ? 'bg-primary text-on-primary' : future ? 'text-silver' : 'text-ink')}>{fromKey(d).getDate()}</span>
              </Ring>
              <span className="absolute bottom-0 flex gap-[3px]" aria-hidden>
                {status === 'complete' && <span className="h-1.5 w-1.5 rounded-full bg-ink" />}
                {status === 'partial' && <span className="h-1.5 w-1.5 rounded-full border border-ink" />}
                {planned && <span className="h-1.5 w-1.5 rounded-full bg-warn" />}
                {photoDays.has(d) && <span className="h-1.5 w-1.5 rounded-full bg-accent" />}
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-4 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[13px] text-silver">
        <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-ink" />Complete</span>
        <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full border border-ink" />Partly logged</span>
        <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-warn" />Planned</span>
        <span className="flex items-center gap-1"><span className="h-1.5 w-1.5 rounded-full bg-accent" />Photos</span>
      </div>
      {inMonth.length > 0 && <p className="mt-2 text-center text-[13px] text-silver" data-testid="cal-summary">{counts.complete ?? 0} complete · {counts.partial ?? 0} partly logged · {(counts.empty ?? 0) + (counts.planned ?? 0)} not logged</p>}
    </section>
  );
}

/**
 * Every day you've logged, newest first, in compact rows grouped by week or month with a summary
 * for each group. Search finds a food or meal; filters narrow to dates or one meal. Days with no
 * food are left out (they're not "0 kcal" days).
 */
function Days({ query, onOpen }: { query: string; onOpen: (d: string) => void }) {
  const entries = useStore((s) => s.entries);
  const goalHistory = useStore((s) => s.goalHistory);
  const profile = useStore((s) => s.profile);
  const daysDone = useStore((s) => s.settings.daysDone);
  const progressPhotos = useStore((s) => s.progressPhotos);
  const meals = useMealOptions();
  const [by, setBy] = useState<'week' | 'month'>('month');
  const [meal, setMeal] = useState<Meal | 'all'>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const today = todayKey();
  const days = useMemo(() => {
    const ql = query.trim().toLowerCase();
    const map = new Map<string, LogEntry[]>();
    for (const e of entries) if (e.date <= today && (!from || e.date >= from) && (!to || e.date <= to)) map.set(e.date, [...(map.get(e.date) ?? []), e]);
    return [...map.entries()]
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, all]) => {
        const list = meal === 'all' ? all : all.filter((e) => e.meal === meal);
        const eaten = eatenOf(list);
        const hits = ql ? list.filter((e) => e.food.name.toLowerCase().includes(ql) || mealLabel(e.meal).toLowerCase().includes(ql)) : [];
        return { date, all, list, eaten, hits, t: sumEntries(eaten), goal: goalOn(date, goalHistory, profile), status: dayStatus(all, daysDone?.[date]), photos: all.filter((e) => e.photoId).length + progressPhotos.filter((p) => p.date === date).length };
      })
      .filter((d) => d.eaten.length > 0 && (!ql || d.hits.length > 0));
  }, [entries, goalHistory, profile, query, meal, from, to, today, daysDone, progressPhotos]);

  const groups = new Map<string, typeof days>();
  for (const d of days) { const k = groupKey(d.date, by); groups.set(k, [...(groups.get(k) ?? []), d]); }
  const label = (k: string) => (by === 'month' ? formatDay(`${k}-01`, { month: 'long', year: 'numeric' }) : `Week of ${formatDay(k, { day: 'numeric', month: 'short' })}${k.slice(0, 4) !== today.slice(0, 4) ? ` ${k.slice(0, 4)}` : ''}`);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2" data-testid="days-filters">
        <Segmented value={by} onChange={setBy} options={[{ value: 'week', label: 'Weeks' }, { value: 'month', label: 'Months' }]} />
        <select value={meal} onChange={(e) => setMeal(e.target.value as Meal | 'all')} className="field !h-10 !w-auto !py-0 text-[14px]" aria-label="Meal" data-testid="days-meal">
          <option value="all">All meals</option>
          {meals.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>
        <span className="flex items-center gap-1.5 text-[13px] text-silver">
          <input type="date" value={from} max={to || today} onChange={(e) => setFrom(e.target.value)} className="field !h-10 !w-[8.6rem] !py-0 text-[13px]" aria-label="From date" data-testid="days-from" />
          –
          <input type="date" value={to} min={from || undefined} max={today} onChange={(e) => setTo(e.target.value)} className="field !h-10 !w-[8.6rem] !py-0 text-[13px]" aria-label="To date" />
        </span>
        {(from || to || meal !== 'all') && <button onClick={() => { setFrom(''); setTo(''); setMeal('all'); }} className="text-[13px] font-semibold text-accent">Clear</button>}
      </div>
      {!days.length ? <Empty icon={<CalendarDays size={22} />} title={query || from || to || meal !== 'all' ? 'No matches' : 'No history yet'} body={query || from || to || meal !== 'all' ? 'Try another word or date range.' : 'Days you log show up here.'} /> : (
        <div className="space-y-5">
          {[...groups.entries()].map(([k, list]) => {
            const avgK = list.reduce((a, d) => a + d.t.kcal, 0) / list.length;
            const avgP = list.reduce((a, d) => a + d.t.protein, 0) / list.length;
            return (
              <section key={k} data-testid="days-group">
                <div className="mb-2 flex items-baseline justify-between gap-2 px-1">
                  <p className="text-sm font-semibold text-silver">{label(k)}</p>
                  <p className="num text-[13px] text-silver" data-testid="days-group-summary">{list.length} day{list.length === 1 ? '' : 's'} · avg {fmt(avgK)} kcal · {fmt(avgP)} g protein</p>
                </div>
                <div className="card divide-y divide-line p-1">
                  {list.map((d) => {
                    const v = d.goal ? d.t.protein / d.goal : 0;
                    const names = [...new Set((d.hits.length ? d.hits : d.eaten).map((e) => splitName(e.food.name).title.split(',')[0]))].slice(0, 3).join(', ');
                    const mealsN = new Set(d.eaten.map((e) => e.meal)).size;
                    return (
                      <button key={d.date} onClick={() => onOpen(d.date)} className="flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left transition active:bg-raised/60" data-testid="days-row" data-date={d.date}>
                        <Ring value={v} size={42} stroke={3.5} color={v >= 1 ? 'accent' : 'ink'} track="raised">
                          <span className="num text-[14px] font-bold">{Number(d.date.slice(8))}</span>
                        </Ring>
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-1.5 text-[15px] font-semibold">{relativeDay(d.date)}<span className="text-[13px] font-medium text-dim">{formatDay(d.date, { weekday: 'short' })}</span></p>
                          <p className="truncate text-[13px] text-silver">{names}</p>
                          <p className="num text-[13px] text-dim">{mealsN} meal{mealsN === 1 ? '' : 's'} · {STATUS_LABEL[d.status]}{d.photos ? ` · ${d.photos} photo${d.photos === 1 ? '' : 's'}` : ''}</p>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="num text-[17px] font-bold leading-none">{fmt(d.t.kcal)}<span className="text-[12px] text-silver"> kcal</span></p>
                          <p className="num mt-1 text-[12px] font-semibold leading-snug text-silver"><span className="text-accent">{fmt(d.t.protein)}g protein</span><br />{fmt(d.t.carbs)}g carbs · {fmt(d.t.fat)}g fat</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

/**
 * Food photos as a visual journal, grouped by day with the meal on each; progress photos apart.
 * Opening a photo shows its food entry and numbers, its caption, and lets you open the day,
 * edit the entry or remove the photo. A photo never counts as food eaten by itself.
 */
function Photos({ onOpen }: { onOpen: (d: string) => void }) {
  const entries = useStore((s) => s.entries);
  const progressPhotos = useStore((s) => s.progressPhotos);
  const lookup = useFoodLookup();
  const meals = useMealOptions();
  const [kind, setKind] = useState<'food' | 'progress'>('food');
  const [meal, setMeal] = useState<Meal | 'all'>('all');
  const [viewing, setViewing] = useState<LogEntry | null>(null);
  const [editing, setEditing] = useState<LogEntry | null>(null);
  const withPhotos = useMemo(() => entries.filter((e) => e.photoId && (meal === 'all' || e.meal === meal)).sort((a, b) => b.date.localeCompare(a.date) || b.loggedAt - a.loggedAt), [entries, meal]);
  const byDate = new Map<string, LogEntry[]>();
  for (const e of withPhotos) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
  const prog = [...progressPhotos].sort((a, b) => b.date.localeCompare(a.date));
  const live = viewing ? entries.find((e) => e.id === viewing.id) ?? null : null;
  return (
    <div data-testid="photos">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <Segmented value={kind} onChange={setKind} options={[{ value: 'food', label: 'Food' }, { value: 'progress', label: 'Progress' }]} />
        {kind === 'food' && (
          <select value={meal} onChange={(e) => setMeal(e.target.value as Meal | 'all')} className="field !h-10 !w-auto !py-0 text-[14px]" aria-label="Meal">
            <option value="all">All meals</option>
            {meals.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
          </select>
        )}
        {kind !== 'food' && <Link to="/insights" className="chip ml-auto !h-10 text-[14px]" data-testid="photos-add"><Camera size={15} /> Progress photos</Link>}
      </div>
      {kind === 'food' ? (!withPhotos.length ? <Empty icon={<Images size={22} />} title="No food photos yet" body="Photos you add when logging food (or with Photo diary in the camera) show up here. A photo is never counted as food until you log what you ate." /> : (
        <div className="space-y-4">
          {[...byDate.entries()].map(([d, list]) => (
            <section key={d}>
              <button onClick={() => onOpen(d)} className="mb-2 flex w-full items-center justify-between px-1 text-left" data-testid="photos-day">
                <span className="text-[14px] font-semibold">{relativeDay(d)} <span className="font-normal text-silver">· {formatDay(d, { weekday: 'short', day: 'numeric', month: 'short' })}</span></span>
                <span className="text-[13px] font-semibold text-accent">Open day</span>
              </button>
              <div className="grid grid-cols-2 gap-3">
                {list.map((e) => <PhotoTile key={e.id} entry={e} onClick={() => setViewing(e)} />)}
              </div>
            </section>
          ))}
        </div>
      )) : (!prog.length ? <Empty icon={<Images size={22} />} title="No progress photos yet" body="Add them from Progress. They're kept apart from food photos." /> : (
        <div className="grid grid-cols-3 gap-2">
          {prog.map((p) => <Link key={p.id} to="/insights" className="block"><ProgressTile photoId={p.photoId} date={p.date} kg={p.kg} /></Link>)}
        </div>
      ))}
      <PhotoViewer entry={live} onClose={() => setViewing(null)} onEdit={(e) => { setViewing(null); setEditing(e); }} onOpenDay={(d) => { setViewing(null); onOpen(d); }} />
      <FoodSheet food={editing ? entryAsFood(editing, lookup) : null} entry={editing ?? undefined} date={editing?.date ?? todayKey()} onClose={() => setEditing(null)} />
    </div>
  );
}

function PhotoViewer({ entry, onClose, onEdit, onOpenDay }: { entry: LogEntry | null; onClose: () => void; onEdit: (e: LogEntry) => void; onOpenDay: (d: string) => void }) {
  const url = usePhotoUrl(entry?.photoId);
  const update = useStore((s) => s.updateEntry);
  const [caption, setCaption] = useState('');
  useEffect(() => { setCaption(entry?.note && entry.note !== 'Photo diary' && !entry.note.startsWith('Portion estimated') ? entry.note : ''); }, [entry?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!entry) return <Sheet open={false} onClose={onClose} title=""><span /></Sheet>;
  const only = isPhotoOnly(entry);
  const n = nutrientsFor(entry.food.per100, entry.grams);
  return (
    <Sheet open onClose={onClose} title={only ? 'Meal photo' : splitName(entry.food.name).title}>
      <div className="" data-testid="photo-viewer">
        {url && <img src={url} alt={entry.food.name} className="max-h-[50vh] w-full rounded-3xl object-cover" />}
        <p className="mt-3 text-[14px] text-silver">{mealLabel(entry.meal)} · {formatDay(entry.date, { weekday: 'long', day: 'numeric', month: 'long' })}{entry.time ? ` · ${entry.time}` : ''}</p>
        {only
          ? <p className="mt-1 text-[14px] text-silver">Photo only: not counted. Log what you ate to add its numbers.</p>
          : <p className="num mt-1 text-[15px] font-semibold">{fmt(entry.grams)} g · {n.kcal == null ? '— ' : fmt(n.kcal)} kcal · <span className="text-accent">{fmt(n.protein, 1)}g protein</span>{n.carbs != null && ` · ${fmt(n.carbs)}g carbs`}{n.fat != null && ` · ${fmt(n.fat)}g fat`}{entry.planned ? ' · planned, not counted' : ''}</p>}
        <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); update(entry.id, { note: caption.trim() || (only ? 'Photo diary' : undefined) }); toast('Caption saved'); }}>
          <input value={caption} onChange={(e) => setCaption(e.target.value)} maxLength={140} placeholder="Add a caption" className="field min-w-0 flex-1" aria-label="Caption" data-testid="photo-caption" />
          <button className="btn-ghost !h-12 !px-4">Save</button>
        </form>
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button onClick={() => onOpenDay(entry.date)} className="btn-ghost !h-11 text-[14px]"><CalendarDays size={15} /> Open day</button>
          {only
            ? <Link to={`/add?date=${entry.date}&meal=${entry.meal}`} className="btn-primary !h-11 text-[14px]"><Plus size={15} /> Log the food</Link>
            : <button onClick={() => onEdit(entry)} className="btn-primary !h-11 text-[14px]">Open entry</button>}
        </div>
        <button onClick={() => {
          if (!confirm('Remove this photo? The food entry stays.')) return;
          if (only) useStore.getState().removeEntry(entry.id); else update(entry.id, { photoId: undefined });
          toast('Photo removed'); onClose();
        }} className="mt-2 w-full py-2 text-[14px] font-semibold text-danger" data-testid="photo-remove">Remove photo</button>
      </div>
    </Sheet>
  );
}

function ProgressTile({ photoId, date, kg }: { photoId: string; date: string; kg?: number }) {
  const url = usePhotoUrl(photoId);
  return (
    <span className="relative block aspect-[3/4] overflow-hidden rounded-2xl bg-raised">
      {url && <img src={url} alt={`Progress photo, ${date}`} className="h-full w-full object-cover" />}
      <span className="absolute inset-x-1 bottom-1 truncate rounded-full bg-black/50 px-1.5 text-center text-[12px] font-semibold text-white">{formatDay(date, { day: 'numeric', month: 'short' })}{kg ? ` · ${kg} kg` : ''}</span>
    </span>
  );
}

function PhotoTile({ entry, onClick }: { entry: LogEntry; onClick: () => void }) {
  const url = usePhotoUrl(entry.photoId);
  const n = nutrientsFor(entry.food.per100, entry.grams);
  const only = isPhotoOnly(entry);
  return (
    <button onClick={onClick} className="group relative aspect-[4/5] overflow-hidden rounded-3xl bg-raised" data-testid="photo-tile">
      {url && <img src={url} alt={entry.food.name} className="h-full w-full object-cover transition group-hover:scale-105" />}
      <span className="absolute left-2 top-2 rounded-full bg-black/45 px-2 py-0.5 text-[12px] font-semibold text-white backdrop-blur-md">{mealLabel(entry.meal)}{entry.time ? ` · ${entry.time}` : ''}</span>
      <div className="absolute inset-x-2 bottom-2 rounded-2xl bg-black/45 p-2.5 text-left text-white backdrop-blur-md">
        <p className="truncate text-xs font-semibold">{only ? (entry.note && entry.note !== 'Photo diary' ? entry.note : 'Meal photo') : splitName(entry.food.name).title}</p>
        <p className="num mt-0.5 text-[13px] font-semibold opacity-80">{only ? 'Photo only · not counted' : `${n.kcal == null ? '—' : fmt(n.kcal)} kcal · ${fmt(n.protein, 1)}g protein`}</p>
      </div>
    </button>
  );
}

/** Everything else they've done, in one place: meal preps, workouts, weigh-ins, charts, plans, recipes, chats. */
export function EverythingElse({ title = "Everything else", onProgress = false }: { title?: string; onProgress?: boolean }) {
  const s = useStore();
  const chats = pastChats();
  const workouts = s.workoutLogs.length + s.exercises.filter((e) => !s.workoutLogs.some((w) => w.date === e.date)).length;
  const rows: { to: string; icon: typeof Scale; title: string; note: string; recent?: { to: string; label: string }[] }[] = [
    { to: '/add?tab=saved', icon: UtensilsCrossed, title: 'Saved meals & meal preps', note: count(s.savedMeals.length, 'saved meal'), recent: s.savedMeals.slice(0, 3).map((m) => ({ to: '/add?tab=saved', label: m.name })) },
    { to: '/workout', icon: Dumbbell, title: 'Workouts', note: count(workouts, 'workout'), recent: [...s.workoutLogs].sort((a, b) => b.startedAt - a.startedAt).slice(0, 3).map((w) => ({ to: '/workout', label: `${w.name} · ${relativeDay(w.date)}` })) },
    { to: '/insights', icon: Scale, title: 'Weight & body', note: s.weights.length ? `${count(s.weights.length, 'weigh-in')}${s.measurements.length ? ` · ${count(s.measurements.length, 'measurement')}` : ''}${s.progressPhotos.length ? ` · ${count(s.progressPhotos.length, 'progress photo')}` : ''}` : 'No weigh-ins yet' },
    { to: '/insights', icon: BarChart3, title: 'Charts & trends', note: 'Calories, macros, protein and weight over time' },
    { to: '/coach?view=plan', icon: ClipboardList, title: 'Meal plans', note: count(s.savedPlans.length, 'saved plan'), recent: s.savedPlans.slice(0, 3).map((p) => ({ to: `/coach?view=plan&open=${p.id}`, label: p.title })) },
    { to: '/recipes?tab=mine', icon: BookOpen, title: 'Recipes', note: count(s.customFoods.filter((c) => c.recipe && !c.archived).length + s.savedRecipes.length, 'saved recipe'), recent: [...s.customFoods.filter((c) => c.recipe && !c.archived).slice(0, 2).map((c) => ({ to: `/my/${encodeURIComponent(c.id)}`, label: c.name })), ...s.savedRecipes.slice(0, 2).map((r) => ({ to: `/recipes?tab=ai&open=${r.id}`, label: r.recipe.title }))].slice(0, 3) },
    { to: '/coach', icon: MessageCircle, title: 'Coach chats', note: count(chats.length, 'chat'), recent: chats.slice(0, 3).map((c) => ({ to: `/coach?chat=${c.id}`, label: c.title })) },
    { to: '/reports', icon: FileText, title: 'Reports', note: 'Any dates, to share or print' },
  ];
  // On the Progress page the graphs and weight are already above, so the food diary takes their place.
  const days = new Set(s.entries.map((e) => e.date)).size;
  const list = onProgress ? [{ to: '/history', icon: CalendarDays, title: 'Food diary', note: days ? `${days} day${days === 1 ? '' : 's'} logged — every meal, by date` : 'Every meal, by date' }, ...rows.filter((r) => r.to !== '/insights')] : rows;
  return (
    <section className="mt-6">
      {title && <p className="mb-2 px-1 text-[15px] font-semibold">{title}</p>}
      <div className="card divide-y divide-line">
        {list.map((r) => (
          <div key={r.title} className="px-4 py-3">
            <Link to={r.to} className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-raised"><r.icon size={18} /></span>
              <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{r.title}</span></span>
              <ChevronRight size={16} className="shrink-0 text-dim" />
            </Link>
            {!!r.recent?.length && (
              <div className="ml-[52px] mt-2 flex flex-wrap gap-1.5">
                {r.recent.map((x, i) => <Link key={i} to={x.to} className="chip !h-8 max-w-full !px-3 text-[13px]"><span className="truncate">{x.label}</span></Link>)}
              </div>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

const count = (n: number, word: string) => (n === 0 ? `No ${word}s yet` : `${n} ${word}${n === 1 ? '' : 's'}`);

/** A collapsible part of the day (activity, water, sleep). Remembers open/closed on this device. */
function DaySection({ id, title, children, forceOpen }: { id: string; title: string; children: ReactNode; forceOpen?: boolean }) {
  const key = `nutivili-diary-${id}`;
  const [open, setOpen] = useState(() => { if (forceOpen) return true; try { return localStorage.getItem(key) !== '0'; } catch { return true; } });
  useEffect(() => { if (forceOpen) setOpen(true); }, [forceOpen]);
  const flip = () => { const v = !open; setOpen(v); try { localStorage.setItem(key, v ? '1' : '0'); } catch { /* private mode */ } };
  return (
    <section data-testid={`day-${id}`}>
      <button onClick={flip} aria-expanded={open} className="flex w-full items-center justify-between px-1 py-1 text-left">
        <span className="text-[15px] font-semibold">{title}</span>
        <ChevronDown size={18} className={open ? 'rotate-180 text-silver transition' : 'text-silver transition'} />
      </button>
      {open && <div className="[&>section:first-child]:mt-2">{children}</div>}
    </section>
  );
}

/** Pick several dates (this week and next) to copy a meal or a whole day to. Future days are added as planned. */
function RepeatSheet({ open, onClose, title, from, count, onConfirm }: { open: boolean; onClose: () => void; title: string; from: string; count: number; onConfirm: (days: string[]) => void }) {
  const today = todayKey();
  const [picked, setPicked] = useState<string[]>([]);
  const [extra, setExtra] = useState<string[]>([]);
  useEffect(() => { if (open) { setPicked([]); setExtra([]); } }, [open]);
  const base = [addDays(today, -1), ...Array.from({ length: 8 }, (_, i) => addDays(today, i))];
  const days = [...new Set([...base, ...extra])].filter((d) => d !== from).sort();
  const toggle = (d: string) => { haptic(); setPicked((p) => (p.includes(d) ? p.filter((x) => x !== d) : [...p, d])); };
  return (
    <Sheet open={open} onClose={onClose} title={title}>
      <div className="" data-testid="repeat-sheet">
        <p className="text-[14px] text-silver">{count} item{count === 1 ? '' : 's'}. Pick as many days as you like; future days are added as planned, so they only count once you’ve eaten them.</p>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {days.map((d) => (
            <button key={d} onClick={() => toggle(d)} aria-pressed={picked.includes(d)} className={cx('chip !h-12 flex-col !gap-0 !px-2 text-[13px]', picked.includes(d) && 'chip-on')} data-testid={`repeat-${d}`}>
              <span className="font-semibold">{d === today ? 'Today' : d === addDays(today, 1) ? 'Tomorrow' : d === addDays(today, -1) ? 'Yesterday' : fromKey(d).toLocaleDateString(undefined, { weekday: 'short' })}</span>
              <span className="text-[12px] opacity-80">{fromKey(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
            </button>
          ))}
        </div>
        <label className="mt-3 flex items-center gap-2 text-[14px]"><span className="text-silver">Another date</span>
          <input type="date" onChange={(e) => { const v = e.target.value; if (v && v !== from) { setExtra((x) => [...new Set([...x, v])]); setPicked((p) => [...new Set([...p, v])]); } }} className="field !h-10 !w-auto !py-0 text-[14px]" aria-label="Add another date" />
        </label>
        <button disabled={!picked.length} onClick={() => { haptic([10, 30, 10]); onConfirm([...picked].sort()); }} className="btn-primary mt-5 w-full" data-testid="repeat-confirm">{picked.length ? `Copy to ${picked.length} day${picked.length === 1 ? '' : 's'}` : 'Pick at least one day'}</button>
      </div>
    </Sheet>
  );
}
