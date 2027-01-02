import { energy, energyNum, energyUnit } from '@/lib/show';
import { typed } from '@/lib/typed';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowUp, BarChart3, Barcode, Camera, CalendarPlus, Bookmark, Droplet, Mic, ChefHat, Dumbbell, PenLine, Search, Trash2, BookOpen, Layers, CalendarDays, ShoppingCart, CalendarHeart, ScanText, SquarePen, Timer, Flower2 } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { todayKey } from '@/lib/dates';
import { useHasTier } from '@/lib/perks';
import { EXERCISES, HAS_DISTANCE, HAS_STEPS, burnedKcal, parseExercise, type ExerciseType, type Intensity, type SaidExercise } from '@/lib/exercise';
import { SR } from './VoiceSheet';
import { Segmented, Sheet, cx, fmt } from './ui';
import { haptic, toast } from './fx';

/** The "+" button's menu: every way to log, in one place. */
export function LogMenu({ open, onClose, date }: { open: boolean; onClose: () => void; date?: string }) {
  const nav = useNavigate();
  const [exercise, setExercise] = useState(false);
  const [pick, setPick] = useState(false);
  const q = date && date !== todayKey() ? `?date=${date}` : '';
  const go = (to: string) => { haptic(); onClose(); nav(to); };
  const and = (path: string, extra: string) => `${path}?${extra}${q ? `&${q.slice(1)}` : ''}`;
  const [editing, setEditing] = useState(false);
  const menu = useStore((s) => s.settings.logMenu);
  const updateSettings = useStore((s) => s.updateSettings);
  const plus = useHasTier('plus');
  const canPeriod = useStore((s) => s.profile?.sex === 'female' && !!s.settings.cycle?.on);
  type Item = { id: string; icon: typeof Search; label: string; sub: string; to?: string; run?: () => void };
  // Shortcuts into features that already exist. People can reorder them, hide any, or add the extras (scan, voice, barcode, water).
  const all: Item[] = [
    { id: 'search', icon: Search, label: 'Search food', sub: 'Foods, recipes, your foods', to: `/add${q}` },
    { id: 'barcode', icon: Barcode, label: 'Scan a barcode', sub: 'Packaged food', to: '/barcode' },
    { id: 'scan', icon: Camera, label: 'Scan food', sub: 'Photo of your plate', to: `/snap${q}` },
    { id: 'meal', icon: Layers, label: 'Create your own meal', sub: 'A dish and its sides, as one meal', to: `/meal${q}` },
    { id: 'recipe', icon: ChefHat, label: 'Create a recipe', sub: 'Ingredients → per serving', to: '/recipe' },
    { id: 'plan', icon: CalendarPlus, label: 'Add to meal plan', sub: 'Pick a day and meal', to: and('/add', 'plan=1') },
    { id: 'saved', icon: Bookmark, label: 'Saved meals', sub: 'Log in one tap', to: and('/add', 'tab=saved') },
    { id: 'workout', icon: Dumbbell, label: 'Log workout', sub: 'Start, follow or record', run: () => { haptic(); onClose(); setPick(true); } },
    { id: 'week', icon: CalendarDays, label: 'Week Plan', sub: 'Plan and organise meals', to: '/coach?view=plan&sub=week' },
    { id: 'post', icon: SquarePen, label: 'Create a post', sub: 'Share it with the community', to: '/post/new' },
    { id: 'library', icon: Flower2, label: 'Explore Wellness', sub: plus ? 'Hair, skin, nails, habits' : 'Comes with Plus', to: '/library' },
    { id: 'grocery', icon: ShoppingCart, label: 'Grocery list', sub: 'Make, save and shop your lists', to: '/grocery' },
    { id: 'voice', icon: Mic, label: 'Say what you ate', sub: 'Speak, check, log', to: and('/add', 'voice=1') },
    { id: 'label', icon: ScanText, label: 'Scan a food label', sub: 'Nutrition facts on the pack', to: and('/snap', 'mode=label') },
    { id: 'water', icon: Droplet, label: 'Log water', sub: 'Glass or bottle', to: '/?water=1' },
    { id: 'fast', icon: Timer, label: 'Fasting timer', sub: 'Start or end a fast', to: '/insights?fast=1' },
    // Only for women who switched the period tracker on (Settings → Wellness).
    ...(canPeriod ? [{ id: 'period', icon: CalendarHeart, label: 'Log period', sub: 'Dates, flow, symptoms', to: '/wellness/cycle?log=1' }] : []),
  ];
  const EXTRAS = ['voice', 'water'];
  const order = [...(menu?.order ?? []).filter((id) => all.some((x) => x.id === id)), ...all.map((x) => x.id).filter((id) => !(menu?.order ?? []).includes(id))];
  // Menus saved before v2 hid barcode and scan by default: bring them back.
  const hidden = new Set((menu?.hidden ?? EXTRAS).filter((id) => menu?.v === 2 || (id !== 'barcode' && id !== 'scan')));
  const sorted = order.map((id) => all.find((x) => x.id === id)!);
  const items = sorted.filter((x) => !hidden.has(x.id));
  const saveMenu = (o: string[], h: Set<string>) => updateSettings({ logMenu: { order: o, hidden: [...h], v: 2 } });
  const move = (id: string, d: -1 | 1) => { const k = order.indexOf(id); const t = k + d; if (t < 0 || t >= order.length) return; haptic(); const next = [...order]; [next[k], next[t]] = [next[t], next[k]]; saveMenu(next, hidden); };
  const flip = (id: string) => { haptic(); const h = new Set(hidden); if (h.has(id)) h.delete(id); else if (order.length - h.size > 1) h.add(id); else return toast('Keep at least one shortcut'); saveMenu(order, h); };
  return (
    <>
      <Sheet open={open} onClose={() => { setEditing(false); onClose(); }} title={editing ? 'Edit menu' : 'Log'} action={<button onClick={() => { haptic(); setEditing((e) => !e); }} className="text-[15px] font-semibold text-accent" data-testid="menu-edit">{editing ? 'Done' : 'Edit'}</button>}>
        {editing ? (
          <div className="pb-1" data-testid="menu-editor">
            <p className="text-[14px] text-silver">Put your shortcuts in the order you like and switch off the ones you don’t use.</p>
            <ul className="mt-3 divide-y divide-line overflow-hidden rounded-3xl bg-surface" style={{ boxShadow: 'var(--shadow)' }}>
              {sorted.map((i, k) => (
                <li key={i.id} className="flex items-center gap-3 px-3.5 py-2.5" data-testid={`menu-row-${i.id}`}>
                  <span className={cx('grid h-9 w-9 shrink-0 place-items-center rounded-full', hidden.has(i.id) ? 'bg-raised text-dim' : 'bg-primary text-on-primary')}><i.icon size={17} /></span>
                  <span className={cx('min-w-0 flex-1 truncate font-semibold', hidden.has(i.id) && 'text-dim')}>{i.label}</span>
                  <button onClick={() => move(i.id, -1)} disabled={k === 0} aria-label={`Move ${i.label} up`} className="grid h-9 w-9 place-items-center rounded-full bg-raised disabled:opacity-30"><ArrowUp size={16} /></button>
                  <button onClick={() => move(i.id, 1)} disabled={k === sorted.length - 1} aria-label={`Move ${i.label} down`} className="grid h-9 w-9 place-items-center rounded-full bg-raised disabled:opacity-30"><ArrowDown size={16} /></button>
                  <button onClick={() => flip(i.id)} role="switch" aria-checked={!hidden.has(i.id)} aria-label={`Show ${i.label}`} className={cx('relative h-7 w-12 shrink-0 rounded-full transition', hidden.has(i.id) ? 'bg-line' : 'bg-accent')}>
                    <span className={cx('absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all', hidden.has(i.id) ? 'left-0.5' : 'left-[22px]')} />
                  </button>
                </li>
              ))}
            </ul>
            <button onClick={() => { haptic(); updateSettings({ logMenu: undefined }); toast('Menu reset'); }} className="mt-3 w-full py-2 text-center text-[14px] font-semibold text-silver" data-testid="menu-reset">Reset to the usual menu</button>
          </div>
        ) : (
        <div className="pb-1" data-testid="log-menu">
          <div className="grid grid-cols-2 gap-2.5">
            {items.map((i) => (
              <button key={i.id} onClick={() => (i.run ? i.run() : go(i.to!))} className="flex flex-col items-start rounded-3xl bg-surface p-3.5 text-left transition active:scale-[.97]" style={{ boxShadow: 'var(--shadow)' }} data-testid={`menu-${i.id}`}>
                <span className="grid h-11 w-11 place-items-center rounded-full bg-primary text-on-primary"><i.icon size={20} /></span>
                <span className="mt-2 font-bold">{i.label}</span>
              </button>
            ))}
          </div>
          <button onClick={() => go('/reports')} className="mt-3 flex w-full items-center gap-3 rounded-3xl bg-raised px-4 py-3 text-left" data-testid="menu-reports">
            <BarChart3 size={18} className="text-accent" /><span className="flex-1 font-semibold">Reports</span>
          </button>
        </div>
        )}
      </Sheet>
      <Sheet open={pick} onClose={() => setPick(false)} title="Exercises">
        <div className="grid gap-2.5">
          <button onClick={() => { haptic(); setPick(false); nav('/train'); }} className="flex items-center gap-3 rounded-3xl bg-surface p-4 text-left" style={{ boxShadow: 'var(--shadow)' }}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary"><BookOpen size={20} /></span>
            <span><span className="block font-bold">See our exercises</span><span className="text-sm text-silver">Workouts and 895 exercises with photos</span></span>
          </button>
          <button onClick={() => { haptic(); setPick(false); setExercise(true); }} className="flex items-center gap-3 rounded-3xl bg-surface p-4 text-left" style={{ boxShadow: 'var(--shadow)' }}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary"><PenLine size={20} /></span>
            <span><span className="block font-bold">Log an activity</span><span className="text-sm text-silver">Walk, run, gym, dance, sport or your own</span></span>
          </button>
        </div>
      </Sheet>
      <ExerciseSheet open={exercise} onClose={() => setExercise(false)} date={date ?? todayKey()} />
    </>
  );
}

export function ExerciseSheet({ open, onClose, date }: { open: boolean; onClose: () => void; date: string }) {
  const navToRoutines = useNavigate();
  const kg = useStore((s) => (s.weights.length ? s.weights[s.weights.length - 1].kg : s.profile?.bodyWeightKg ?? 0));
  const add = useStore((s) => s.addExercise);
  const addBurned = useStore((s) => s.settings.addBurned ?? false);
  const updateSettings = useStore((s) => s.updateSettings);
  const [type, setType] = useState<ExerciseType>('run');
  const [intensity, setIntensity] = useState<Intensity>('medium');
  const [minutes, setMinutes] = useState('30');
  const [ownKcal, setOwnKcal] = useState('');
  const [name, setName] = useState('');
  const [sets, setSets] = useState('');
  const [reps, setReps] = useState('');
  const [load, setLoad] = useState('');
  const [secs, setSecs] = useState('');
  const [dist, setDist] = useState('');
  const [exNote, setExNote] = useState('');
  const [custom, setCustom] = useState('');
  const [stepsN, setStepsN] = useState('');
  const [time, setTime] = useState('');
  const unit = useStore((s) => s.settings.bodyUnit);
  const mins = Number(minutes) || 0;
  const estimate = burnedKcal(type, intensity, mins, kg);
  const kcal = ownKcal ? Number(ownKcal) : estimate;

  function save() {
    const num = (v: string) => (Number(v) > 0 ? Number(v) : undefined);
    const own = type === 'other' ? custom.trim().slice(0, 40) : '';
    const detail = own ? { name: own } : name.trim() ? { name: name.trim().slice(0, 40), sets: num(sets), reps: num(reps), weightKg: num(load) ? Math.round((unit === 'lb' ? num(load)! / 2.20462 : num(load)!) * 10) / 10 : undefined, seconds: num(secs) } : undefined;
    const d = Number(dist.replace(',', '.'));
    const km = d > 0 ? Math.round((unit === 'lb' ? d * 1.609344 : d) * 100) / 100 : undefined;
    const st = Number(stepsN) > 0 ? Math.round(Number(stepsN)) : undefined;
    add({ date, type, intensity, minutes: mins, kcal, manual: !!ownKcal, ...(detail && { detail }), ...(km && { km }), ...(st && { steps: st }), ...(time && { time }), ...(exNote.trim() && { note: exNote.trim().slice(0, 120) }) });
    setName(''); setSets(''); setReps(''); setLoad(''); setSecs(''); setCustom(''); setStepsN(''); setTime(''); setDist('');
    haptic([10, 30, 10]);
    toast(`${own || EXERCISES[type].label} saved · ${ownKcal ? '' : '~'}${energy(kcal)}`);
    setOwnKcal('');
    onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} title="Log an activity">
      <SayExercise date={date} kg={kg} onDone={onClose} />
      <p className="mb-2 mt-5 text-xs font-bold uppercase tracking-wide text-dim">Or fill it in</p>
      <button onClick={() => { onClose(); navToRoutines('/workout'); }} className="btn-primary mb-2 w-full"><Dumbbell size={18} /> Start a live workout (timer, sets, rest)</button>
      <button onClick={() => { onClose(); navToRoutines('/routines'); }} className="mb-4 flex w-full items-center gap-3 rounded-2xl bg-accent/10 px-4 py-3 text-left font-semibold text-accent"><Dumbbell size={18} /> Use a saved routine (sets, reps, weights)</button>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(EXERCISES) as ExerciseType[]).map((t) => (
          <button key={t} onClick={() => setType(t)} className={cx('chip !h-10', type === t && 'chip-on')}>{EXERCISES[t].label}</button>
        ))}
      </div>
      {type === 'other' && <input className="field mt-3" maxLength={40} placeholder="What did you do? e.g. Skipping rope, gardening" value={custom} onChange={(e) => setCustom(e.target.value)} aria-label="Activity name" />}
      <p className="label mt-5">Intensity</p>
      <Segmented full value={intensity} onChange={setIntensity} options={[{ value: 'low', label: 'Light' }, { value: 'medium', label: 'Moderate' }, { value: 'high', label: 'Hard' }]} />
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div>
          <label className="label" htmlFor="ex-min">Minutes</label>
          <input id="ex-min" inputMode="numeric" className="field text-xl font-bold" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, '').slice(0, 3))} />
        </div>
        <div>
          <label className="label" htmlFor="ex-kcal">Calories (kcal)</label>
          <input id="ex-kcal" inputMode="numeric" className="field text-xl font-bold" value={ownKcal} onChange={(e) => setOwnKcal(e.target.value.replace(/\D/g, '').slice(0, 4))} placeholder={String(estimate)} />
        </div>
      </div>
      <p className="mt-2 text-xs text-dim">{ownKcal ? 'Using your number (e.g. from your watch).' : kg ? `Estimated from your weight and the activity. Type your own if your watch shows a number.` : 'Add your weight in Profile for an estimate.'}</p>
      <div className="mt-4 grid grid-cols-2 gap-3">
        {HAS_DISTANCE.includes(type) && (
          <div>
            <label className="label" htmlFor="ex-dist">Distance <span className="font-normal text-dim">({unit === 'lb' ? 'mi' : 'km'})</span></label>
            <input id="ex-dist" inputMode="decimal" className="field" value={dist} onChange={(e) => setDist(e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))} placeholder="optional" />
          </div>
        )}
        {HAS_STEPS.includes(type) && (
          <div>
            <label className="label" htmlFor="ex-steps">Steps</label>
            <input id="ex-steps" inputMode="numeric" className="field" value={stepsN} onChange={(e) => setStepsN(e.target.value.replace(/\D/g, '').slice(0, 6))} placeholder="optional" />
          </div>
        )}
        <div>
          <label className="label" htmlFor="ex-time">Time</label>
          <input id="ex-time" type="time" className="field" value={time} onChange={(e) => setTime(e.target.value)} />
        </div>
      </div>
      <input className="field mt-3" maxLength={120} placeholder="Note (optional), e.g. felt strong" value={exNote} onChange={(e) => setExNote(e.target.value)} aria-label="Workout note" />
      <p className="label mt-5">Exercise detail <span className="font-normal text-dim">(optional)</span></p>
      <input className="field" maxLength={40} placeholder="e.g. Bench press, weighted plank, farmer’s carry" value={name} onChange={(e) => setName(e.target.value)} />
      {name.trim() && (
        <div className="mt-2 grid grid-cols-4 gap-2">
          {([['Sets', sets, setSets, 2], ['Reps', reps, setReps, 3], [unit, load, setLoad, 5], ['Secs', secs, setSecs, 4]] as const).map(([l, v, set, max]) => (
            <label key={l} className="rounded-2xl bg-raised p-2 text-center">
              <span className="block text-xs font-semibold text-silver">{l}</span>
              <input inputMode="decimal" value={v} onChange={(e) => set(typed(e.target.value).slice(0, max))} className="num mt-0.5 w-full bg-transparent text-center text-[17px] font-bold outline-none" placeholder="–" aria-label={l} />
            </label>
          ))}
        </div>
      )}
      {name.trim() && <p className="mt-1.5 text-xs text-dim">Fill in what applies: weight and reps for lifts, weight and seconds for holds and carries.</p>}
      <label className="mt-4 flex items-center justify-between rounded-2xl bg-raised px-4 py-3">
        <span><span className="block font-semibold">Add burned calories to my budget</span><span className="text-xs text-silver">Your daily calories go up on workout days</span></span>
        <input type="checkbox" checked={addBurned} onChange={(e) => updateSettings({ addBurned: e.target.checked })} className="h-5 w-5 accent-[rgb(var(--accent))]" />
      </label>
      <button onClick={save} disabled={!mins || (type === 'other' && !custom.trim())} className="btn-primary mt-5 w-full">Save activity</button>
    </Sheet>
  );
}

/** Today's workouts, for the Home screen. */
export function ExerciseList({ date }: { date: string }) {
  const all = useStore((s) => s.exercises);
  const list = useMemo(() => all.filter((e) => e.date === date), [all, date]);
  const remove = useStore((s) => s.removeExercise);
  const update = useStore((s) => s.updateExercise);
  const unit = useStore((s) => s.settings.bodyUnit);
  const [edit, setEdit] = useState<{ id: string; minutes: string; kcal: string } | null>(null);
  if (!list.length) return null;
  return (
    <section className="mt-6">
      <h2 className="mb-3 px-1 text-xl font-semibold tracking-tight">Exercise</h2>
      <div className="card p-2">
        {list.map((e) => (
          <div key={e.id} className="flex items-center gap-4 p-3">
            <span className="grid h-12 w-12 place-items-center rounded-2xl bg-raised"><Dumbbell size={20} /></span>
            <div className="min-w-0 flex-1">
              <p className="font-bold">{e.detail?.name ?? EXERCISES[e.type].label}</p>
              {e.detail && <p className="num text-sm font-semibold">{describeDetail(e.detail, unit)}</p>}
              <p className="text-sm text-silver">{e.minutes} min{e.km ? ` · ${unit === 'lb' ? `${(e.km / 1.609344).toFixed(1)} mi` : `${e.km} km`}` : ''} · {e.intensity === 'low' ? 'light' : e.intensity === 'medium' ? 'moderate' : 'hard'}{e.manual ? '' : ' · estimate'}</p>
              {e.note && <p className="text-xs text-silver">{e.note}</p>}
            </div>
            {edit?.id === e.id ? (
              <div className="flex items-center gap-1.5">
                <input inputMode="numeric" aria-label="Minutes" className="field !h-10 !w-16 !px-2 text-center" value={edit.minutes} onChange={(x) => setEdit({ ...edit, minutes: x.target.value.replace(/\D/g, '').slice(0, 3) })} />
                <input inputMode="numeric" aria-label="Calories burned" className="field !h-10 !w-20 !px-2 text-center" value={edit.kcal} onChange={(x) => setEdit({ ...edit, kcal: x.target.value.replace(/\D/g, '').slice(0, 4) })} />
                <button className="btn-primary !h-10 !px-3 text-sm" disabled={!Number(edit.minutes)} onClick={() => { update(e.id, { minutes: Number(edit.minutes), kcal: Number(edit.kcal) || 0, manual: true }); setEdit(null); }}>Save</button>
              </div>
            ) : (
              <button onClick={() => setEdit({ id: e.id, minutes: String(e.minutes), kcal: String(Math.round(e.kcal)) })} className="num text-right" aria-label="Edit workout"><span className="block text-lg font-bold text-accent">+{fmt(energyNum(e.kcal))}</span><span className="text-xs text-silver">{energyUnit()} · edit</span></button>
            )}
            <button onClick={() => remove(e.id)} className="grid h-9 w-9 place-items-center rounded-full text-dim" aria-label="Delete workout"><Trash2 size={16} /></button>
          </div>
        ))}
      </div>
    </section>
  );
}

/** "3 × 8 · 60 kg" or "40 kg · 45 s". */
export function describeDetail(d: NonNullable<import('@/lib/exercise').ExerciseEntry['detail']>, unit: 'kg' | 'lb'): string {
  const w = d.weightKg ? `${fmt(unit === 'lb' ? d.weightKg * 2.20462 : d.weightKg, 1)} ${unit}` : '';
  const sr = d.sets && d.reps ? `${d.sets} × ${d.reps}` : d.reps ? `${d.reps} reps` : d.sets ? `${d.sets} sets` : '';
  return [sr, w, d.seconds ? `${d.seconds} s` : ''].filter(Boolean).join(' · ');
}

/** "I walked 30 minutes and did 40 minutes of weights" → logged. Times are never guessed: missing ones are asked for. */
function SayExercise({ date, kg, onDone }: { date: string; kg: number; onDone: () => void }) {
  const add = useStore((s) => s.addExercise);
  const [text, setText] = useState('');
  const [items, setItems] = useState<SaidExercise[] | null>(null);
  const [listening, setListening] = useState(false);
  const read = (t: string) => { const r = parseExercise(t); setItems(r); if (!r.length) toast('Say what you did and for how long — e.g. “walked 30 minutes”.'); };
  function mic() {
    if (!SR) { toast('Voice isn’t available in this browser — type it instead.'); return; }
    const r = new SR(); r.lang = navigator.language || 'en-GB'; r.interimResults = true; r.continuous = false;
    let last = '';
    r.onresult = (e) => { last = Array.from(e.results).map((x) => x[0].transcript).join(' '); setText(last); };
    r.onend = () => { setListening(false); if (last) read(last); };
    r.onerror = () => setListening(false);
    setListening(true); haptic();
    try { r.start(); } catch { setListening(false); }
  }
  const ready = !!items?.length && items.every((i) => i.type && i.minutes);
  function save() {
    for (const i of items!) add({ date, type: i.type!, intensity: i.intensity, minutes: i.minutes!, kcal: burnedKcal(i.type!, i.intensity, i.minutes!, kg), manual: false, note: i.text.slice(0, 120), ...(i.km && { km: i.km }) });
    haptic([10, 30, 10]);
    toast(`${items!.length === 1 ? EXERCISES[items![0].type!].label : `${items!.length} activities`} logged`);
    setItems(null); setText(''); onDone();
  }
  const set = (k: number, patch: Partial<SaidExercise>) => setItems((cur) => cur!.map((x, i) => (i === k ? { ...x, ...patch } : x)));
  return (
    <div>
      <p className="mb-2 text-[15px] font-semibold">Just tell us what you did</p>
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) read(text); }} className="flex gap-2">
        <input className="field flex-1" placeholder="e.g. walked 30 min, then 45 min of weights" value={text} onChange={(e) => setText(e.target.value)} aria-label="What exercise did you do?" />
        <button type="button" onClick={mic} className={cx('grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full bg-raised', listening && 'animate-pulse bg-primary text-on-primary')} aria-label="Say what you did"><Mic size={19} /></button>
      </form>
      {items && items.length > 0 && (
        <div className="mt-3 space-y-2">
          {items.map((i, k) => (
            <div key={k} className="rounded-2xl bg-raised p-3">
              <div className="flex flex-wrap items-center gap-2">
                <select value={i.type ?? ''} onChange={(e) => set(k, { type: (e.target.value || null) as ExerciseType | null })} className="rounded-xl bg-surface px-2 py-1.5 text-sm font-semibold" aria-label="Activity">
                  {!i.type && <option value="">Which activity?</option>}
                  {(Object.keys(EXERCISES) as ExerciseType[]).map((t) => <option key={t} value={t}>{EXERCISES[t].label}</option>)}
                </select>
                <label className="flex items-center gap-1 text-sm"><input inputMode="numeric" value={i.minutes ?? ''} placeholder="?" onChange={(e) => set(k, { minutes: Number(e.target.value.replace(/\D/g, '').slice(0, 3)) || null })} className="w-14 rounded-xl bg-surface px-2 py-1.5 text-center font-semibold" aria-label="Minutes" /> min</label>
                <select value={i.intensity} onChange={(e) => set(k, { intensity: e.target.value as Intensity })} className="rounded-xl bg-surface px-2 py-1.5 text-sm" aria-label="How hard"><option value="low">Light</option><option value="medium">Moderate</option><option value="high">Hard</option></select>
              </div>
              <p className="mt-1.5 text-xs text-silver">{!i.minutes ? 'How many minutes? We don’t guess.' : !i.type ? 'Pick the activity.' : kg ? `About ${energy(burnedKcal(i.type, i.intensity, i.minutes, kg))} (estimate)${i.km ? ` · ${fmt(i.km, 1)} km` : ''}` : 'Add your weight in Profile for a calorie estimate.'}</p>
            </div>
          ))}
          <button onClick={save} disabled={!ready} className="btn-primary w-full">Add {items.length === 1 ? 'it' : `all ${items.length}`}</button>
        </div>
      )}
    </div>
  );
}
