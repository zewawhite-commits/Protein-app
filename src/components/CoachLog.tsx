import { useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useAllFoods, useFoodDb } from '@/lib/hooks';
import { confidentMatch, searchFoods, splitName } from '@/lib/foods';
import { gramsFor, parseSaid } from '@/lib/describe';
import { servingOf } from '@/lib/plantProtein';
import { addDays, todayKey } from '@/lib/dates';
import { MEAL_LABELS, useMealOptions } from '@/lib/meals';
import { AddMealChip } from './AddMeal';
import type { Food, Meal } from '@/lib/types';
import { Link, useNavigate } from 'react-router-dom';
import { withoutParts } from '@/lib/plates';
import { handOver } from '@/lib/plateDraft';
import { dishForWithout, withoutNote } from '@/lib/without';
import { cx, fmt } from './ui';
import { haptic, tappedTwice, toast } from './fx';

/** "I ate two eggs and toast", "log 200 g rice for lunch", "add chicken to tomorrow's dinner". */
const ATE = /\b(i|we)\s+(just\s+|also\s+)?(ate|had|have had|drank|finished|eaten)\b|^\s*(log|add|track|record)\b|\bfor (breakfast|lunch|dinner)\b.*\b(i|we) (had|ate)\b/i;
export const wantsToLog = (text: string) => ATE.test(text) && !/\?\s*$/.test(text.trim()) && !/\b(should|can|could|what|which|how much should)\b/i.test(text);

const MEAL_WORD: [RegExp, Meal][] = [[/\bbreakfast\b/i, 'breakfast'], [/\blunch\b/i, 'lunch'], [/\bdinner|supper\b/i, 'dinner'], [/\bsnacks?\b/i, 'snack']];
const strip = (t: string) => t
  .replace(/\b(i|we)\s+(just\s+|also\s+)?(ate|had|have had|drank|finished|eaten)\b/gi, ' ')
  .replace(/^\s*(please\s+)?(log|add|track|record)\b/i, ' ')
  .replace(/\b(for|at|to|in)\s+(my\s+)?(today'?s?\s+|tomorrow'?s?\s+|yesterday'?s?\s+)?(breakfast|lunch|dinner|supper|snacks?)\b/gi, ' ')
  .replace(/\b(today|tonight|this (morning|afternoon|evening)|yesterday|tomorrow|to my diary|to my (meal )?plan|in my diary)\b/gi, ' ')
  .replace(/\s+/g, ' ').trim();

/** Weight of one of something people count ("two eggs"): a "serving (2)" is two items; else a medium/whole piece. */
function perItem(food: Food): number {
  const ps = food.portions ?? [];
  const counted = ps.find((p) => /\((\d+)\)/.test(p.label) && !/small|large/i.test(p.label)) ?? ps.find((p) => /\((\d+)\)/.test(p.label));
  if (counted) return counted.grams / Number(/\((\d+)\)/.exec(counted.label)![1]);
  const one = ps.find((p) => /^1 (medium|large|whole|piece|egg|slice|fruit|item)\b/i.test(p.label)) ?? ps.find((p) => /^1 [a-z]/i.test(p.label) && !/cup|tbsp|tsp|oz|serving|portion|plate|bowl/i.test(p.label));
  return one?.grams ?? servingOf(food).grams;
}

interface Row { said: string; food: Food | undefined; grams: number; without?: string[] }
/** "Pasta without cheese" counts as that dish's other ingredients. */
const eaten = (r: Row) => (r.without && r.food && withoutParts(r.food, r.grams, r.without)) || [{ food: r.food!, grams: r.grams, name: splitName(r.food!.name).title, unit: 'g' }];

/** The coach's "Log these?" card: foods read from what you wrote, matched to the database, amounts you can change. */
export function CoachLogCard({ text }: { text: string }) {
  const nav = useNavigate();
  const { db } = useFoodDb();
  const custom = useStore((s) => s.customFoods);
  const addEntry = useStore((s) => s.addEntry);
  const plan = /\btomorrow|meal plan|plan\b/i.test(text);
  const date = /\byesterday\b/i.test(text) ? addDays(todayKey(), -1) : /\btomorrow\b/i.test(text) ? addDays(todayKey(), 1) : todayKey();
  const [meal, setMeal] = useState<Meal | undefined>(() => MEAL_WORD.find(([re]) => re.test(text))?.[1]);
  const meals = useMealOptions(meal);
  const all = useAllFoods(); // more dishes arrive just after the app opens: match again then
  const initial = useMemo<Row[]>(() => {
    if (!db) return [];
    return parseSaid(strip(text)).slice(0, 8).map((p) => {
      const food = dishForWithout(p.text, confidentMatch([p.text], { custom }) ?? searchFoods(p.text, { custom, limit: 1 })[0], p.without);
      const grams = food ? gramsFor(food, p.qty, p.unit, p.size)?.grams ?? (p.qty && !p.unit ? perItem(food) * p.qty : servingOf(food).grams) : 0;
      return { said: p.text, food, grams: Math.round(grams), without: p.without };
    });
  }, [db, all, text, custom]); // eslint-disable-line react-hooks/exhaustive-deps
  const [rows, setRows] = useState<Row[] | null>(null);
  const list = rows ?? initial;
  const [done, setDone] = useState<'plan' | 'diary' | null>(null);
  if (!db || !list.length) return null;
  const ok = list.filter((r) => r.food && r.grams > 0);
  const foods = ok.flatMap(eaten);
  const kcal = foods.reduce((t, r) => t + ((r.food.per100.kcal ?? 0) * r.grams) / 100, 0);
  const protein = foods.reduce((t, r) => t + ((r.food.per100.protein ?? 0) * r.grams) / 100, 0);
  const log = (asPlan: boolean) => {
    if (!meal || tappedTwice('coach')) return;
    haptic(15);
    // "I ate it now" on tomorrow's food means today.
    const day = !asPlan && date > todayKey() ? todayKey() : date;
    for (const r of ok) {
      const parts = eaten(r), plate = parts.length > 1 ? { id: crypto.randomUUID(), name: `${splitName(r.food!.name).title}, no ${r.without!.join(' or ')}`, dish: r.food!.id } : undefined;
      for (const p of parts) addEntry({ date: day, meal, food: plate ? { ...p.food, name: p.name } : p.food, grams: p.grams, planned: asPlan, ...(plate && { plate: { ...plate, unit: p.unit } }) });
    }
    setDone(asPlan ? 'plan' : 'diary');
    toast(asPlan ? `Planned for ${MEAL_LABELS[meal].toLowerCase()}` : `Logged to ${MEAL_LABELS[meal].toLowerCase()} · ${fmt(kcal)} kcal`);
  };
  if (done) return <p className="flex items-center gap-1.5 text-[13px] font-semibold text-good"><Check size={15} /> {done === 'plan' ? 'Added to your plan. It isn’t counted as eaten.' : 'Logged to your diary. Your totals are updated.'}</p>;
  return (
    <div className="card w-full p-3 text-left text-ink" data-testid="coach-log">
      <p className="text-[14px] font-bold">{plan || date > todayKey() ? 'Add these to your meal plan?' : 'Log these to your diary?'}</p>
      <ul className="mt-2 space-y-1.5">
        {list.map((r, i) => (
          <li key={i} className="flex items-center gap-2 text-[14px]">
            <span className="min-w-0 flex-1"><span className="block truncate">{r.food ? `${splitName(r.food.name).title}${eaten(r).length > 1 ? `, no ${r.without!.join(' or ')}` : ''}` : <span className="text-warn">“{r.said}” not found</span>}</span>{r.food && r.without && <span className="block text-[13px] text-silver">{withoutNote(r.food, r.grams, r.without)}</span>}</span>
            {r.food && <label className="flex items-center rounded-xl bg-raised px-2"><input inputMode="numeric" value={r.grams} onChange={(e) => setRows(list.map((x, k) => (k === i ? { ...x, grams: Number(e.target.value.replace(/\D/g, '')) || 0 } : x)))} className="num w-12 bg-transparent py-1 text-center font-bold outline-none" aria-label={`Grams of ${r.said}`} /><span className="text-[13px] text-silver">g</span></label>}
          </li>
        ))}
      </ul>
      <div className="mt-2 flex flex-wrap gap-1.5">{meals.map((m) => <button key={m.value} onClick={() => setMeal(m.value)} aria-pressed={meal === m.value} className={cx('chip !h-9 !px-3 text-[13px]', meal === m.value && 'chip-on')}>{m.label}</button>)}<AddMealChip onAdded={setMeal} className="chip !h-9 !px-3 text-[13px]" /></div>
      <p className="num mt-2 text-[13px] text-silver">{fmt(kcal)} kcal · {fmt(protein)} g protein · numbers from the food database</p>
      {ok.length > 0 && <Link to="/meal" onClick={(e) => { e.preventDefault(); nav(handOver(foods, { date: !plan && date > todayKey() ? todayKey() : date, meal, plan })); }} className="mt-1 flex min-h-11 items-center text-[14px] font-semibold text-accent" data-testid="coach-plate">Change what’s in it</Link>}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button onClick={() => log(plan)} disabled={!ok.length || !meal} className="btn-primary !h-10 text-[14px]">{!meal ? 'Choose a meal' : plan || date > todayKey() ? 'Add to plan' : 'Log'}</button>
        <button onClick={() => log(!plan)} disabled={!ok.length || !meal} className="btn-ghost !h-10 text-[14px]">{plan || date > todayKey() ? 'I ate it now' : 'Plan instead'}</button>
      </div>
    </div>
  );
}

/** "I cooked the jollof rice": cooking isn't eating. Ask first; log only what was eaten, or keep it as cooked for later. */
const COOKED = /\b(i|we)\s+(just\s+)?(cooked|made|prepared|baked)\b/i;
export const saysCooked = (text: string) => COOKED.test(text) && !/\?\s*$/.test(text.trim());

export function CoachCookedCard({ text }: { text: string }) {
  const [answer, setAnswer] = useState<'ate' | 'later' | 'which' | null>(null);
  const { db } = useFoodDb();
  const custom = useStore((s) => s.customFoods);
  const addEntry = useStore((s) => s.addEntry);
  const ateText = text.replace(COOKED, 'I ate');
  if (answer === 'ate') return <CoachLogCard text={ateText} />;
  if (answer === 'later') return <p className="flex items-center gap-1.5 text-[13px] font-semibold text-good"><Check size={15} /> Saved as cooked in your plan. Not counted until you eat it.</p>;
  const later = (meal: Meal) => {
    if (tappedTwice('coach-later')) return;
    if (db) for (const p of parseSaid(strip(ateText)).slice(0, 8)) {
      const food = dishForWithout(p.text, confidentMatch([p.text], { custom }) ?? searchFoods(p.text, { custom, limit: 1 })[0], p.without);
      if (!food) continue;
      const r: Row = { said: p.text, food, without: p.without, grams: Math.round(gramsFor(food, p.qty, p.unit, p.size)?.grams ?? servingOf(food).grams) };
      const parts = eaten(r), plate = parts.length > 1 ? { id: crypto.randomUUID(), name: `${splitName(food.name).title}, no ${p.without!.join(' or ')}`, dish: food.id } : undefined;
      const ids = parts.map((x) => addEntry({ date: todayKey(), meal, food: plate ? { ...x.food, name: x.name } : x.food, grams: x.grams, planned: true, ...(plate && { plate: { ...plate, unit: x.unit } }) }).id);
      useStore.setState((st) => ({ entries: st.entries.map((x) => (ids.includes(x.id) ? { ...x, cooked: true } : x)) }));
    }
    haptic(); setAnswer('later');
  };
  return (
    <div className="card w-full p-3 text-left text-ink" data-testid="coach-cooked">
      <p className="text-[14px] font-bold">Nice! Did you eat it?</p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button onClick={() => { haptic(); setAnswer('ate'); }} className="btn-primary !h-10 text-[14px]">Yes, log what I ate</button>
        <button onClick={() => { haptic(); setAnswer('which'); }} className="btn-ghost !h-10 text-[14px]">Not yet</button>
      </div>
      {answer === 'which' && (
        <div className="mt-2">
          <p className="text-[13px] text-silver">Which meal is it for?</p>
          <div className="mt-1.5 grid grid-cols-4 gap-1">{(['breakfast', 'lunch', 'dinner', 'snack'] as Meal[]).map((m) => <button key={m} onClick={() => later(m)} className="chip !h-8 justify-center !px-1 text-[13px]">{MEAL_LABELS[m]}</button>)}</div>
        </div>
      )}
    </div>
  );
}

/** "Hey", "hi there", "good morning": a short hello back, answered on the phone (no AI credit used). */
export function greetingReply(q: string, name?: string): string | null {
  if (!/^\s*(h(i|ey+|ello|iya)|yo|hiya|good (morning|afternoon|evening)|sup|what'?s up)( there| coach)?[\s!.,😊👋]*$/i.test(q)) return null;
  return `Hi${name ? ` ${name.split(' ')[0]}` : ''}! What can I help you with — ideas for a meal, logging something, or checking your day?`;
}

/** "How much protein / how many calories do I have left?" from the real diary and targets. */
export function remainingAnswer(q: string, c: { targets?: Partial<Record<'kcal' | 'protein' | 'carbs' | 'fat', number | null>>; today?: Partial<Record<'kcal' | 'protein' | 'carbs' | 'fat', number | null>> }): string | null {
  if (!/\b(how (much|many)|what'?s|whats)\b.*\b(left|remaining|to go)\b|\bremaining (calories|protein|kcal|carbs|fat)\b|\bhave i (eaten|had)\b.*\b(protein|calories|kcal)\b/i.test(q)) return null;
  const t = c.targets ?? {}, d = c.today ?? {};
  const line = (k: 'kcal' | 'protein' | 'carbs' | 'fat', label: string, u: string) => {
    const eaten = Math.round(d[k] ?? 0);
    if (t[k] == null) return `${label}: ${eaten}${u} eaten (no target set).`;
    const left = Math.round((t[k] as number) - eaten);
    return `${label}: ${eaten}${u} of ${Math.round(t[k] as number)}${u}, ${left >= 0 ? `${left}${u} left` : `${-left}${u} over`}.`;
  };
  const asksProtein = /protein/i.test(q), asksKcal = /calorie|kcal/i.test(q);
  const parts = asksProtein && !asksKcal ? [line('protein', 'Protein', ' g')] : asksKcal && !asksProtein ? [line('kcal', 'Calories', ' kcal')] : [line('kcal', 'Calories', ' kcal'), line('protein', 'Protein', ' g'), line('carbs', 'Carbs', ' g'), line('fat', 'Fat', ' g')];
  return `From your diary today:\n${parts.map((p) => `- ${p}`).join('\n')}`;
}
