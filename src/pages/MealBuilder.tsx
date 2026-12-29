import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Minus, Plus, Search, Trash2 } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useFoodDb } from '@/lib/hooks';
import { searchFoods, splitName } from '@/lib/foods';
import { servingOf } from '@/lib/plantProtein';
import { addDays, fromKey, todayKey } from '@/lib/dates';
import { MEAL_LABELS } from '@/lib/meals';
import type { Food, LogEntry, Meal } from '@/lib/types';
import { cx, fmt } from '@/components/ui';
import { haptic, tappedTwice, toast } from '@/components/fx';

type Item = { food: Food; grams: number };
const MEALS: Meal[] = ['breakfast', 'brunch', 'lunch', 'dinner', 'snack'];
const n = (v: number | null | undefined) => v ?? 0;

/** The plate being built, kept while the app is open so leaving the screen doesn't lose it. */
const DRAFT = 'nutivili-plate';
interface Draft { items: Item[]; name: string; cooked: string }
function readDraft(): Draft | null {
  try { const d = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null') as Draft | null; return d && Array.isArray(d.items) && d.items.length ? d : null; } catch { return null; }
}
const writeDraft = (d: Draft | null) => { try { if (d) sessionStorage.setItem(DRAFT, JSON.stringify(d)); else sessionStorage.removeItem(DRAFT); } catch { /* storage blocked: still works on this screen */ } };

/**
 * Build a meal, step by step: 1) add the foods on your plate, 2) check the amounts and totals,
 * 3) choose what to do with it: add it to your diary, plan it for later, and/or save it to reuse.
 * Nothing is logged until you choose.
 */
export default function MealBuilder() {
  const nav = useNavigate();
  const [params] = useSearchParams();
  const { db } = useFoodDb();
  const custom = useStore((s) => s.customFoods);
  const addEntry = useStore((s) => s.addEntry);
  const saveMeal = useStore((s) => s.saveMeal);
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [q, setQ] = useState('');
  const [draft] = useState(readDraft);
  const [restored, setRestored] = useState(!!draft);
  const [items, setItems] = useState<Item[]>(draft?.items ?? []);
  const [name, setName] = useState(draft?.name ?? '');
  const [meal, setMeal] = useState<Meal | undefined>(() => (params.get('meal') as Meal) || undefined);
  const [date, setDate] = useState(params.get('date') ?? todayKey());
  const [keep, setKeep] = useState(true);
  const [cooked, setCooked] = useState(draft?.cooked ?? '');
  useEffect(() => writeDraft(items.length ? { items, name, cooked } : null), [items, name, cooked]);
  const results = useMemo(() => (db && q.trim().length > 1 ? searchFoods(q, { limit: 12, custom }) : []), [db, q, custom]);
  const total = items.reduce((t, i) => ({ kcal: t.kcal + (n(i.food.per100.kcal) * i.grams) / 100, protein: t.protein + (n(i.food.per100.protein) * i.grams) / 100, carbs: t.carbs + (n(i.food.per100.carbs) * i.grams) / 100, fat: t.fat + (n(i.food.per100.fat) * i.grams) / 100 }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
  const add = (f: Food) => { haptic(); setItems((x) => [...x, { food: f, grams: servingOf(f).grams }]); setQ(''); toast(`${splitName(f.name).title} added`); };
  const setGrams = (i: number, g: number) => setItems((x) => x.map((it, j) => (j === i ? { ...it, grams: Math.max(0, Math.round(g)) } : it)));
  const today = todayKey();
  const future = date > today;

  function finish(action: 'diary' | 'plan' | 'save') {
    const list = items.filter((i) => i.grams > 0);
    if (!list.length) return;
    if (action !== 'save' && !meal) { toast('Choose which meal first'); return; }
    if (tappedTwice('plate')) return;
    if (action !== 'save' && meal) for (const i of list) addEntry({ date, meal, food: i.food, grams: i.grams, planned: action === 'plan' || future });
    if (action === 'save' || keep) saveMeal(name.trim() || defaultName(list), list.map((i) => ({ foodId: i.food.id, food: i.food, grams: i.grams }) as unknown as LogEntry));
    writeDraft(null);
    haptic([10, 30, 10]);
    toast(action === 'save' ? 'Saved to Saved meals' : action === 'plan' || future ? `Planned for ${fromKey(date).toLocaleDateString(undefined, { weekday: 'long' })}${keep ? ' and saved' : ''}` : `Added to ${meal ? MEAL_LABELS[meal] : 'your diary'}${keep ? ' and saved to Saved meals' : ''}`);
    nav(action === 'save' ? '/add?tab=saved' : date === today ? '/' : `/?date=${date}`, { replace: true });
  }

  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-28">
      <header className="pt-safe flex items-center gap-3 pb-3">
        <button onClick={() => (step > 1 ? setStep((s) => (s - 1) as 1 | 2) : nav(-1))} className="grid h-11 w-11 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }} aria-label="Back"><ArrowLeft size={20} /></button>
        <h1 className="flex-1 text-[26px] font-extrabold tracking-tight">Build a meal</h1>
      </header>
      <ol className="mb-4 grid grid-cols-3 gap-2 text-center text-[13px] font-semibold" aria-label="Steps">
        {['Add foods', 'Check amounts', 'Log or save'].map((l, i) => (
          <li key={l} className={cx('rounded-full px-2 py-1.5', step === i + 1 ? 'bg-primary text-on-primary' : step > i + 1 ? 'bg-accent/12 text-accent' : 'bg-surface text-silver')}>{i + 1}. {l}</li>
        ))}
      </ol>

      {restored && items.length > 0 && (
        <p className="mb-3 flex items-center justify-between gap-3 px-1 text-[14px] text-silver" data-testid="plate-restored">Your unfinished plate is still here.
          <button onClick={() => { setItems([]); setName(''); setCooked(''); setStep(1); setRestored(false); }} className="min-h-11 shrink-0 font-semibold text-accent">Start over</button>
        </p>
      )}
      {step === 1 && (
        <section data-testid="meal-step-1">
          <label className="relative block">
            <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-silver" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search a food, e.g. rice, grilled chicken" className="field !pl-11" aria-label="Search foods to add" />
          </label>
          {results.length > 0 && (
            <ul className="card mt-2 divide-y divide-line p-1">
              {results.map((f) => (
                <li key={f.id}><button onClick={() => add(f)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left">
                  <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{splitName(f.name).title}</span><span className="block truncate text-[13px] text-silver">{splitName(f.name).detail || f.category} · {fmt(f.per100.kcal ?? 0)} kcal / 100 g</span></span>
                  <Plus size={18} className="shrink-0 text-accent" />
                </button></li>
              ))}
            </ul>
          )}
          {db && q.trim().length > 1 && !results.length && <p className="mt-3 px-1 text-[14px] text-silver">Nothing found. Try another word.</p>}
          <Plate items={items} onGrams={setGrams} onRemove={(i) => setItems((x) => x.filter((_, j) => j !== i))} />
        </section>
      )}

      {step === 2 && (
        <section data-testid="meal-step-2">
          <Plate items={items} onGrams={setGrams} onRemove={(i) => setItems((x) => x.filter((_, j) => j !== i))} />
          <label className="label mt-5" htmlFor="meal-name">Name this meal</label>
          <input id="meal-name" className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder={items.length ? defaultName(items) : 'e.g. My usual breakfast'} maxLength={60} />
          <label className="label mt-5" htmlFor="meal-cooked">Weight after cooking (optional)</label>
          <div className="relative"><input id="meal-cooked" inputMode="decimal" className="field pr-10" value={cooked} onChange={(e) => setCooked(e.target.value.replace(/[^\d.]/g, ''))} placeholder={`Raw total ${fmt(items.reduce((t, i) => t + i.grams, 0))} g`} /><span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-silver">g</span></div>
          {(() => { const w = Number(cooked) > 0 ? Number(cooked) : items.reduce((t, i) => t + i.grams, 0); return w > 0 && (
            <p className="num mt-2 rounded-2xl bg-raised px-4 py-3 text-[14px]" data-testid="meal-per100">Per 100 g of the finished meal: <b>{fmt((total.kcal * 100) / w)} kcal</b> · {fmt((total.protein * 100) / w, 1)} g protein · {fmt((total.carbs * 100) / w, 1)} g carbs · {fmt((total.fat * 100) / w, 1)} g fat</p>
          ); })()}
        </section>
      )}

      {step === 3 && (
        <section data-testid="meal-step-3" className="space-y-4">
          <div>
            <p className="label">Meal</p>
            <div className="grid grid-cols-5 gap-1.5">{MEALS.map((m) => <button key={m} onClick={() => setMeal(m)} aria-pressed={meal === m} className={cx('chip !h-10 justify-center !px-1 text-[13px]', meal === m && 'chip-on')}>{MEAL_LABELS[m]}</button>)}</div>
          </div>
          <div>
            <p className="label">Day</p>
            <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5">
              {[-1, 0, 1, 2, 3, 4, 5, 6].map((d) => addDays(today, d)).map((d) => <button key={d} onClick={() => setDate(d)} aria-pressed={date === d} className={cx('chip !h-10 shrink-0 text-[14px]', date === d && 'chip-on')}>{d === today ? 'Today' : d === addDays(today, -1) ? 'Yesterday' : fromKey(d).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric' })}</button>)}
            </div>
          </div>
          <label className="flex items-center gap-3 rounded-2xl bg-raised px-4 py-3 text-[15px]">
            <input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} className="h-5 w-5 accent-[rgb(var(--accent))]" />
            Also save it to Saved meals, to log again in one tap
          </label>
          <div className="grid gap-2">
            {future
              ? <button onClick={() => finish('plan')} className="btn-primary w-full">Plan it for {fromKey(date).toLocaleDateString(undefined, { weekday: 'long' })}</button>
              : <><button onClick={() => finish('diary')} className="btn-primary w-full"><Check size={18} /> Add to food diary</button>
                <button onClick={() => finish('plan')} className="btn-ghost w-full">Plan it instead (not eaten yet)</button></>}
            <button onClick={() => finish('save')} className="btn-ghost w-full">Only save it, don’t log</button>
          </div>
        </section>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/95 px-5 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 backdrop-blur">
        <div className="mx-auto flex max-w-lg items-center gap-3">
          <p className="num min-w-0 flex-1 text-[14px]"><b>{fmt(total.kcal)} kcal</b> · {fmt(total.protein)} g protein<span className="block text-[12px] text-silver">{items.length} food{items.length === 1 ? '' : 's'} · carbs {fmt(total.carbs)} g · fat {fmt(total.fat)} g</span></p>
          {step < 3 && <button onClick={() => setStep((s) => (s + 1) as 2 | 3)} disabled={!items.length} className="btn-primary !h-12 !px-6" data-testid="meal-next">Next</button>}
        </div>
      </div>
    </div>
  );
}

const defaultName = (items: Item[]) => items.slice(0, 2).map((i) => splitName(i.food.name).title).join(' + ') + (items.length > 2 ? ` + ${items.length - 2} more` : '');

function Plate({ items, onGrams, onRemove }: { items: Item[]; onGrams: (i: number, g: number) => void; onRemove: (i: number) => void }) {
  if (!items.length) return <p className="card mt-4 p-5 text-[15px] text-silver">Your plate is empty. Search and tap + to add each food (e.g. rice, stew, chicken, salad).</p>;
  return (
    <ul className="card mt-4 divide-y divide-line p-1" aria-label="On your plate">
      {items.map((it, i) => (
        <li key={i} className="flex items-center gap-2 px-3 py-2.5">
          <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{splitName(it.food.name).title}</span><span className="num block text-[13px] text-silver">{fmt((n(it.food.per100.kcal) * it.grams) / 100)} kcal · {fmt((n(it.food.per100.protein) * it.grams) / 100)} g protein</span></span>
          <button onClick={() => onGrams(i, it.grams - 10)} className="grid h-8 w-8 place-items-center rounded-full bg-raised" aria-label={`Less ${it.food.name}`}><Minus size={14} /></button>
          <label className="flex items-center rounded-xl bg-raised px-2"><input inputMode="numeric" value={it.grams} onChange={(e) => onGrams(i, Number(e.target.value.replace(/\D/g, '')) || 0)} className="num w-12 bg-transparent py-1.5 text-center font-bold outline-none" aria-label={`Grams of ${it.food.name}`} /><span className="text-[13px] text-silver">g</span></label>
          <button onClick={() => onGrams(i, it.grams + 10)} className="grid h-8 w-8 place-items-center rounded-full bg-raised" aria-label={`More ${it.food.name}`}><Plus size={14} /></button>
          <button onClick={() => onRemove(i)} className="grid h-8 w-8 place-items-center text-dim" aria-label={`Remove ${it.food.name}`}><Trash2 size={15} /></button>
        </li>
      ))}
    </ul>
  );
}
