import { MacroSplit } from './MacroSplit';
import { energy, energyNum, energyUnit } from '@/lib/show';
import { NumField } from './NumField';
import { useMemo, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useAllFoods, useFoodDb } from '@/lib/hooks';
import { splitName } from '@/lib/foods';
import { isBoil } from '@/lib/describe';
import { BOIL_DISH, boilParts, counts, eatenGrams, foodsOf, mealNotes, mealSums, partRow, pickFood, readMeal, rowName, shellInfo, type CoachMeal, type MealRow } from '@/lib/coachMeal';
import { addDays, todayKey } from '@/lib/dates';
import { MEAL_LABELS, useMealOptions } from '@/lib/meals';
import { MealPicker } from './MealPicker';
import type { LogEntry, Meal } from '@/lib/types';
import { Link, useNavigate } from 'react-router-dom';
import { partFood } from '@/lib/plates';
import { handOver } from '@/lib/plateDraft';
import { withoutNote } from '@/lib/without';
import { AllergyMention } from './Allergy';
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

/** The coach's "Log these?" card: foods read from what you wrote, matched to the database. Anything can be changed, added or taken out. */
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
  const read = useMemo<CoachMeal>(() => (db ? readMeal(strip(text), custom) : { rows: [] }), [db, all, text, custom]); // eslint-disable-line react-hooks/exhaustive-deps
  const [rows, setRows] = useState<MealRow[] | null>(null);
  const list = rows ?? read.rows;
  const boil = !!read.name && isBoil(read.name);
  const [adding, setAdding] = useState(false);
  const [keep, setKeep] = useState(false);
  const [done, setDone] = useState<'plan' | 'diary' | null>(null);
  if (!db || (!list.length && !read.name && !rows)) return null;
  const put = (key: string, next: Partial<MealRow> | null) => setRows(next ? list.map((r) => (r.key === key ? { ...r, ...next } : r)) : list.filter((r) => r.key !== key));
  const ok = list.filter(counts), sums = mealSums(list), notes = mealNotes(list), waiting = list.length - ok.length;
  const ahead = plan || date > todayKey();
  const log = (asPlan: boolean) => {
    if (!meal || tappedTwice('coach')) return;
    haptic(15);
    // "I ate it now" on tomorrow's food means today.
    const day = !asPlan && date > todayKey() ? todayKey() : date;
    const whole = read.name || keep ? { id: crypto.randomUUID(), name: read.name ?? 'My meal', ...(boil && { dish: BOIL_DISH }) } : undefined;
    const made: LogEntry[] = [];
    for (const r of ok) {
      const parts = foodsOf(r), plate = whole ?? (parts.length > 1 ? { id: crypto.randomUUID(), name: `${splitName(r.food!.name).title}, no ${r.without!.join(' or ')}`, dish: r.food!.id } : undefined);
      for (const p of parts) made.push(addEntry({ date: day, meal, food: plate ? { ...p.food, name: p.name } : p.food, grams: p.grams, planned: asPlan, ...(plate && { plate: { ...plate, unit: p.unit } }) }));
    }
    if (keep) useStore.getState().saveMeal(whole!.name, made, { dish: boil ? BOIL_DISH : undefined });
    setDone(asPlan ? 'plan' : 'diary');
    toast(asPlan ? `Planned for ${MEAL_LABELS[meal].toLowerCase()}` : `Logged to ${MEAL_LABELS[meal].toLowerCase()} · ${energy(sums.kcal)}`);
  };
  if (done) return <p className="flex items-center gap-1.5 text-[13px] font-semibold text-good"><Check size={15} /> {done === 'plan' ? 'Added to your plan. It isn’t counted as eaten.' : 'Logged to your diary. Your totals are updated.'}{keep && ' Saved in your meals.'}</p>;
  const more = boil ? boilParts().filter((p) => !list.some((r) => r.food?.id === p.foodId)) : [];
  return (
    <div className="card w-full p-4 text-left text-ink" data-testid="coach-log">
      <p className="text-[15px] font-bold">{!list.length ? `What was in your ${read.name!.toLowerCase()}?` : read.name ?? (ahead ? 'Add these to your meal plan?' : 'Log these to your diary?')}</p>
      {!list.length && <p className="mt-0.5 text-[13px] text-silver">Everyone’s is different. Tap what you had, then set the amounts.</p>}
      <ul className="divide-y divide-line">
        {list.map((r) => <Row key={r.key} r={r} onChange={(n) => put(r.key, n)} />)}
      </ul>
      {(adding || !list.length) && more.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5" data-testid="coach-parts">
          {more.map((p) => <button key={p.foodId} onClick={() => { const n = partRow(p); if (n) { haptic(); setRows([...list, n]); setAdding(true); } }} className="chip !h-9 !px-3 text-[13px]"><Plus size={13} /> {p.name}</button>)}
        </div>
      )}
      {!list.length && (
        <div className="mt-3 flex flex-wrap gap-x-4">
          <button onClick={() => { const f = partFood(BOIL_DISH); if (f) { haptic(); setRows([{ key: 'usual', said: read.name!, food: f, grams: 450, usual: true }]); } }} className="min-h-11 text-[14px] font-semibold text-accent" data-testid="coach-usual">Not sure: use a usual plate</button>
          <Link to="/barcode" className="flex min-h-11 items-center text-[14px] font-semibold text-accent">It came in a packet</Link>
        </div>
      )}
      {list.length > 0 && (
        <>
          <AllergyMention text={list.map(rowName).join(', ')} />
          <div className="mt-1 flex flex-wrap items-center gap-x-4">
            {boil && !adding && more.length > 0 && <button onClick={() => { haptic(); setAdding(true); }} className="flex min-h-11 items-center gap-1 text-[14px] font-semibold text-accent" data-testid="coach-add"><Plus size={15} /> Add something</button>}
            {ok.length > 0 && <Link to="/meal" onClick={(e) => { e.preventDefault(); nav(handOver(sums.foods, { name: read.name, date: !plan && date > todayKey() ? todayKey() : date, meal, plan })); }} className="flex min-h-11 items-center text-[14px] font-semibold text-accent" data-testid="coach-plate">{read.name ? 'Change how it was cooked' : 'Change what’s in it'}</Link>}
          </div>
          <div className="num border-t border-line pt-3" data-testid="coach-total">
            <p className="flex items-baseline justify-between"><span className="text-[15px] font-bold">Total</span><span className="text-[20px] font-bold">{fmt(energyNum(sums.kcal))} <span className="text-[13px] font-semibold text-silver">{energyUnit()}</span></span></p>
            <p className="text-[13px] text-silver">{fmt(sums.protein)} g protein · {fmt(sums.carbs)} g carbs · {fmt(sums.fat)} g fat · {fmt(sums.fiber)} g fibre</p>
            {waiting > 0 && <p className="mt-1 text-[13px] font-semibold text-warn">{waiting} {waiting === 1 ? 'food isn’t' : 'foods aren’t'} counted yet. Answer above, or take {waiting === 1 ? 'it' : 'them'} out.</p>}
            {notes.length > 0 && <div className="mt-1.5 space-y-0.5 text-[13px] text-silver" data-testid="coach-notes">{notes.map((n) => <p key={n}>{n}</p>)}</div>}
          </div>
          <div className="mt-3"><MealPicker value={meal} onChange={(m) => setMeal(m)} options={meals} /></div>
          {ok.length > 1 && <label className="mt-1 flex min-h-11 items-center gap-2.5 text-[14px] font-semibold"><input type="checkbox" checked={keep} onChange={(e) => { haptic(); setKeep(e.target.checked); }} className="h-5 w-5 accent-[rgb(var(--accent))]" data-testid="coach-keep" /> Save to log again</label>}
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button onClick={() => log(plan)} disabled={!ok.length || !meal} className="btn-primary !h-11 text-[14px]">{!meal ? 'Choose a meal' : ahead ? 'Add to plan' : 'Log'}</button>
            <button onClick={() => log(!plan)} disabled={!ok.length || !meal} className="btn-ghost !h-11 text-[14px]">{ahead ? 'I ate it now' : 'Plan instead'}</button>
          </div>
        </>
      )}
    </div>
  );
}

/** One food: its amount, what that adds, and a question only when the answer changes the numbers. */
function Row({ r, onChange }: { r: MealRow; onChange: (next: Partial<MealRow> | null) => void }) {
  const [asked, setAsked] = useState(false);
  const can = r.food && !r.usual ? shellInfo(r.food) : null, info = r.askShell || r.shell || asked ? can : null;
  const g = eatenGrams(r), per = r.food?.per100, ready = counts(r);
  const noShare = !!r.food && !!r.shell && r.shell !== 'meat' && !g;
  return (
    <li className="py-2.5" data-testid="coach-row">
      <div className="flex items-center gap-2">
        <span className="min-w-0 flex-1">
          <span className="block text-[15px] font-semibold leading-snug">{rowName(r)}{r.food && r.without && `, no ${r.without.join(' or ')}`}</span>
          {ready && <span className="num block text-[13px] text-silver">{energy(((per!.kcal ?? 0) * g) / 100)}{g !== r.grams && ` · ${fmt(g)} g eaten`}</span>}
          {ready && <MacroSplit r={{ food: r.food!, grams: g }} />}
          {r.food && r.without && <span className="block text-[13px] text-silver">{withoutNote(r.food, r.grams, r.without)}</span>}
          {!r.food && !r.options && <span className="block text-[13px] text-warn">Not found. Take it out, or add it from food search.</span>}
        </span>
        {r.food && <label className="flex h-10 items-center rounded-xl bg-raised px-2"><NumField value={r.grams} onValue={(v) => onChange({ grams: v ?? 0, usual: false })} className="num w-12 bg-transparent text-center text-[16px] font-bold outline-none" aria-label={`Grams of ${rowName(r)}`} /><span className="text-[13px] text-silver">g</span></label>}
        <button onClick={() => { haptic(); onChange(null); }} className="grid h-10 w-9 shrink-0 place-items-center rounded-full text-dim active:bg-raised" aria-label={`Take out ${rowName(r)}`}><X size={17} /></button>
      </div>
      {r.options && (
        <div className="mt-1.5" data-testid="coach-which">
          <p className="text-[13px] text-silver">Which one is it?</p>
          <div className="mt-1 flex flex-wrap gap-1.5">{r.options.map((f) => <button key={f.id} onClick={() => { haptic(); onChange(pickFood(r, f)); }} className="chip !h-9 !px-3 text-[13px]">{splitName(f.name).title}</button>)}</div>
        </div>
      )}
      {can && !info && <button onClick={() => { haptic(); setAsked(true); }} className="-mb-1 min-h-9 text-[13px] font-semibold text-accent">{/cob/i.test(can.choices[1].label) ? 'Weighed with the cob?' : 'Weighed with shells?'}</button>}
      {info && (
        <div className="mt-1.5" data-testid="coach-shells">
          {r.askShell && !r.shell && <p className="mb-1 text-[13px] text-silver">How was it weighed?</p>}
          <div className="flex flex-wrap gap-1.5">{info.choices.map((c) => <button key={c.id} onClick={() => { haptic(); onChange({ shell: c.id }); }} aria-pressed={(r.shell ?? (r.askShell ? undefined : 'meat')) === c.id} className={cx('chip !h-9 !px-3 text-[13px]', (r.shell ?? (r.askShell ? undefined : 'meat')) === c.id && 'chip-on')}>{c.label}</button>)}</div>
          {noShare && <p className="mt-1 text-[13px] text-warn">There’s no published shell weight for this one. Enter the meat only, or how many you had.</p>}
        </div>
      )}
    </li>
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
    const read = db ? readMeal(strip(ateText), custom) : { rows: [] as MealRow[] };
    const whole = 'name' in read && read.name ? { id: crypto.randomUUID(), name: read.name } : undefined;
    for (const r of read.rows.filter((x) => x.food && x.grams > 0)) {
      const parts = foodsOf(r), plate = whole ?? (parts.length > 1 ? { id: crypto.randomUUID(), name: `${splitName(r.food!.name).title}, no ${r.without!.join(' or ')}`, dish: r.food!.id } : undefined);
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
