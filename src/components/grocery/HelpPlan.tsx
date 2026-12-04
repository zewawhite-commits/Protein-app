import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, CircleCheck, Minus, Plus, Repeat, Search, ShieldCheck, Trash2, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useAllFoods } from '@/lib/hooks';
import { splitName } from '@/lib/foods';
import { addDays, formatDay, todayKey } from '@/lib/dates';
import { buildIndex, cuisinesOf, type IndexedRecipe } from '@/lib/recipeIndex';
import { fitsPrefs } from '@/lib/goals';
import { CUISINES } from '@/lib/cuisines';
import { AVOID_CHOICES, allergensInAll } from '@/lib/allergens';
import { applyPantry, everyday, fmtQty, grouped, mergeItems, newList, recipeNeeds, toBuy, type GroceryItem, type GroceryList, type GroceryUnit, type ListMeal, type PantryItem } from '@/lib/grocery';
import { FoodVisual } from '@/components/FoodIcon';
import { Sheet, cx } from '@/components/ui';
import { haptic, toast } from '@/components/fx';
import type { Diet, Food, Meal } from '@/lib/types';

type Goal = 'everyday' | 'protein' | 'weight' | 'family' | 'describe' | 'specific';
const GOALS: { id: Goal; title: string; sub: string; name: string }[] = [
  { id: 'everyday', title: 'Everyday meals', sub: 'Balanced, easy and practical', name: 'Everyday weekly shopping' },
  { id: 'protein', title: 'High-protein meals', sub: 'More protein, muscle support', name: 'High protein weekly shopping' },
  { id: 'weight', title: 'Weight management', sub: 'Lighter, nutrient-dense meals', name: 'Lighter meals shopping' },
  { id: 'family', title: 'Family meals', sub: 'Filling dishes that are easy to share', name: 'Family shopping' },
  { id: 'describe', title: 'Describe what I fancy', sub: 'Tell us in your own words', name: 'My weekly shopping' },
  { id: 'specific', title: 'Specific recipes', sub: 'I already have meals in mind', name: 'My recipes shopping' },
];
const DIETS = ['Halal', 'Kosher', 'Vegetarian', 'Vegan', 'Pescatarian', 'Gluten-free', 'Dairy-free'] as const;
const DIET_OF: Record<string, Diet> = { Vegetarian: 'vegetarian', Vegan: 'vegan', Pescatarian: 'pescatarian' };
const SLOTS = [{ id: 'breakfast', label: 'Breakfast' }, { id: 'lunch', label: 'Lunch' }, { id: 'dinner', label: 'Dinner' }] as const;
type Slot = (typeof SLOTS)[number]['id'];
/** Things most kitchens keep; ticked ones are taken off the list. */
const STAPLES = ['Rice', 'Cooking oil', 'Onions', 'Tomatoes', 'Salt', 'Garlic', 'Black pepper', 'Stock cubes', 'Flour', 'Sugar', 'Eggs', 'Butter', 'Milk', 'Pasta', 'Curry powder', 'Thyme', 'Paprika', 'Soy sauce'];
/** Liked cuisines (from onboarding) → what to look for in a dish's country or style. */
const LIKE_RE: Record<string, RegExp> = {
  British: /United Kingdom|England|Scotland|Wales|Ireland|British|Irish/, American: /United States|Canada|American/, Italian: /Ital/, Mediterranean: /Mediterranean|Italy|Greece|Spain|Lebanon|Cyprus/,
  Mexican: /Mexic/, Chinese: /China|Chinese/, Indian: /India/, Japanese: /Japan/, Thai: /Thai/, 'Middle Eastern': /Middle Eastern/, French: /France|French/, Spanish: /Spain|Spanish/,
  Korean: /Korea/, Caribbean: /Caribbean|Jamaica|Trinidad/, Turkish: /Türkiye|Turk/, Greek: /Gree/, Vietnamese: /Vietnam/, 'Latin American': /Latin American/,
  'West African': /Nigeria|Ghana|Senegal|West African|Benin|Togo|Sierra|Liberia|Gambia|Mali|Burkina|Ivory|Côte/, 'East African': /Kenya|Tanzania|Uganda|Ethiopia|East African|Rwanda|Somalia/,
  'North African': /Morocco|Tunisia|Algeria|Egypt|Libya|North African/, 'Southern African': /South Africa|Zimbabwe|Botswana|Namibia|Southern African|Zambia|Mozambique/,
  Pakistani: /Pakistan/, 'Eastern European': /Poland|Russia|Ukraine|Hungary|Romania|Czech|Eastern European/, Filipino: /Philippin|Filipino/, Indonesian: /Indonesia/, 'Fast food': /burger|pizza|fries|hot dog|nuggets/i,
};
/** The main protein of a dish, so ideas aren't all chicken. */
const PROTEIN_RE = /\b(shrimps?|prawns?|chicken|beef|pork|lamb|mutton|goat|turkey|duck|salmon|tuna|cod|tilapia|sardines?|mackerel|fish|crab|lobster|squid|octopus|mussels?|clams?|eggs?|tofu|tempeh|lentils?|chickpeas?|beans?|paneer|cheese|yogh?urt|seitan)\b/;
const MAIN_ALIAS: Record<string, string> = { shrimp: 'shellfish', shrimps: 'shellfish', prawn: 'shellfish', prawns: 'shellfish', crab: 'shellfish', lobster: 'shellfish', squid: 'shellfish', octopus: 'shellfish', mussel: 'shellfish', mussels: 'shellfish', clam: 'shellfish', clams: 'shellfish', salmon: 'fish', tuna: 'fish', cod: 'fish', tilapia: 'fish', sardine: 'fish', sardines: 'fish', mackerel: 'fish', egg: 'eggs', lentil: 'lentils', chickpea: 'beans', chickpeas: 'beans', bean: 'beans', mutton: 'lamb', yoghurt: 'yogurt' };
const words = (s: string) => s.toLowerCase().split(/[,;/]+|\band\b/).map((w) => w.trim()).filter((w) => w.length > 2);

/** A dish the person could pick: from the recipe library or their own recipes. */
export interface Dish { key: string; name: string; food: Food; servingGrams: number; country?: string; type: string; ingredients: { name: string; grams: number }[]; yieldGrams?: number; main: string; kcal: number | null; protein: number | null }
interface Pick { slot: Slot; day: string; dish: Dish | null; on: boolean }

const dishOf = (r: IndexedRecipe): Dish => {
  const g = r.food.portions?.[0]?.grams ?? 300;
  const per = (v: number | null | undefined) => (v == null ? null : Math.round((v * g) / 100));
  const main = PROTEIN_RE.exec(`${r.name} ${r.ingredients.map((i) => i.name).join(' ')}`.toLowerCase())?.[1] ?? 'other';
  return { key: r.food.id, name: r.name, food: r.food, servingGrams: g, country: r.country, type: r.type, ingredients: r.ingredients, yieldGrams: r.yieldGrams, main: MAIN_ALIAS[main] ?? main, kcal: per(r.food.per100.kcal), protein: per(r.food.per100.protein) };
};

/**
 * "Help me plan my shopping", step by step: what it's for → people, days, meals and preferences →
 * what's already at home → meal ideas to keep, swap or remove → the list (every ingredient on its
 * own line) → saved, with the option to put the meals in the Meal Planner. Nothing is planned or
 * logged without the person choosing it.
 */
export function HelpPlan({ onBack, onView }: { onBack: () => void; onView: (id: string) => void }) {
  const foods = useAllFoods();
  const profile = useStore((s) => s.profile);
  const custom = useStore((s) => s.customFoods);
  const pantry = useStore((s) => s.pantry);
  const setPantry = useStore((s) => s.setPantry);
  const save = useStore((s) => s.saveGroceryList);
  const addEntry = useStore((s) => s.addEntry);
  const hideKcal = useStore((s) => !!s.settings.hideCalories);
  const [step, setStep] = useState<'goal' | 'prefs' | 'pantry' | 'meals' | 'preview' | 'saved'>('goal');
  const [goal, setGoal] = useState<Goal>('everyday');
  const [fancy, setFancy] = useState('');
  const [people, setPeople] = useState(1);
  const [days, setDays] = useState(7);
  const [slots, setSlots] = useState<Slot[]>(['dinner']);
  const [diets, setDiets] = useState<string[]>(() => [...(profile?.dietPrefs ?? []).filter((d) => (DIETS as readonly string[]).includes(d)), ...Object.entries(DIET_OF).filter(([, v]) => v === profile?.diet).map(([k]) => k)]);
  const [likes, setLikes] = useState<string[]>(profile?.cuisines ?? []);
  const [avoidText, setAvoidText] = useState('');
  const [enjoy, setEnjoy] = useState('');
  const [have, setHave] = useState<Record<string, { on: boolean; qty: string; unit: GroceryUnit }>>({});
  const [picks, setPicks] = useState<Pick[]>([]);
  const [chooseFor, setChooseFor] = useState<number | 'new' | null>(null);
  const [name, setName] = useState('');
  const [removed, setRemoved] = useState<string[]>([]);
  const [saved, setSaved] = useState<GroceryList | null>(null);
  const [planned, setPlanned] = useState(false);
  const allergies = profile?.avoid ?? [];
  const start = todayKey();
  const dayList = Array.from({ length: days }, (_, i) => addDays(start, i));

  // Pantry step starts from what's already in the pantry.
  useEffect(() => {
    if (step !== 'pantry') return;
    setHave((h) => {
      const out = { ...h };
      for (const p of pantry) if (!out[p.name]) out[p.name] = { on: true, qty: p.qty != null ? String(p.qty) : '', unit: p.unit ?? 'g' };
      for (const n of STAPLES) if (!out[n]) out[n] = { on: false, qty: '', unit: 'g' };
      return out;
    });
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  const prefs = useMemo(() => {
    const extra = words(avoidText);
    const avoidNamed = AVOID_CHOICES.filter((a) => extra.some((w) => a.toLowerCase().startsWith(w) || w.startsWith(a.toLowerCase().replace(/s$/, ''))));
    const diet = (diets.map((d) => DIET_OF[d]).find(Boolean) ?? (profile?.diet && !Object.values(DIET_OF).includes(profile.diet) ? profile.diet : undefined)) as Diet | undefined;
    return { diet, dietPrefs: diets.filter((d) => !DIET_OF[d]), avoid: [...new Set([...allergies, ...avoidNamed])], words: extra.filter((w) => !avoidNamed.some((a) => a.toLowerCase().startsWith(w))) };
  }, [avoidText, diets, allergies, profile?.diet]);

  const library = useMemo(() => (foods ? buildIndex(foods) : null), [foods]);
  const mine = useMemo<Dish[]>(() => custom.filter((c) => c.recipe && !c.archived).map((c) => {
    const g = c.portions?.[0]?.grams ?? 300;
    const total = c.recipe!.ingredients.reduce((a, i) => a + i.grams, 0);
    const per = (v: number | null | undefined) => (v == null ? null : Math.round((v * g) / 100));
    return { key: c.id, name: splitName(c.name).title, food: c, servingGrams: g, type: 'Mains', ingredients: c.recipe!.ingredients.map((i) => ({ name: i.name, grams: i.grams })), yieldGrams: c.recipe!.cookedGrams || total, main: 'other', kcal: per(c.per100.kcal), protein: per(c.per100.protein) };
  }), [custom]);

  const fits = (d: Dish) => fitsPrefs(d.food, prefs) && !allergensInAll([d.name, ...d.ingredients.map((i) => i.name)], prefs.avoid).length && !prefs.words.some((w) => `${d.name} ${d.ingredients.map((i) => i.name).join(' ')}`.toLowerCase().includes(w));

  /** Ideas for one kind of meal, best first for what the list is for. */
  const ranked = useMemo(() => {
    if (!library) return { breakfast: [] as Dish[], main: [] as Dish[] };
    const liked = likes.map((l) => LIKE_RE[l]).filter(Boolean);
    const want = [...words(enjoy), ...(goal === 'describe' ? words(fancy) : [])];
    const westAfrica = likes.includes('West African') || want.some((w) => /nigeria|jollof|egusi|suya|ghana/.test(w));
    const score = (d: Dish, r: IndexedRecipe) => {
      const k = d.kcal ?? 0, p = d.protein ?? 0, ratio = k ? (p * 100) / k : 0;
      const text = `${r.country ?? ''} ${r.cuisine} ${cuisinesOf(r.country, r.cuisine).join(' ')} ${r.name}`;
      const ing = `${r.name} ${r.ingredients.map((i) => i.name).join(' ')}`.toLowerCase();
      let s = goal === 'protein' ? Math.min(ratio, 12) + Math.min(p, 45) / 6
        : goal === 'weight' ? (k && k <= 550 ? 6 : 0) + Math.min(ratio, 14) - Math.max(0, k - 550) / 60
          : goal === 'family' ? (r.type === 'Mains' || r.type === 'Soups & stews' ? 3 : 0) + Math.min((r.yieldGrams ?? 0) / Math.max(1, d.servingGrams), 8) / 2 + Math.min(p, 35) / 8 - Math.abs(k - 650) / 150
            : 8 - Math.abs(k - 550) / 80 + Math.min(p, 35) / 7;
      if (liked.some((re) => re.test(text))) s += 8;
      if (want.length && want.some((w) => ing.includes(w))) s += 10;
      // International first: Nigerian dishes sit lower unless West African food is wanted.
      if (r.country === 'Nigeria' && !westAfrica) s -= 4;
      return s;
    };
    const build = (filter: (r: IndexedRecipe, d: Dish) => boolean) => library
      .map((r) => ({ r, d: dishOf(r) }))
      .filter(({ r, d }) => filter(r, d) && fits(d))
      .map((x) => ({ ...x, s: score(x.d, x.r) }))
      .sort((a, b) => b.s - a.s)
      .map((x) => x.d);
    const mealOk = (d: Dish) => (d.kcal ?? 0) >= 150 && (d.protein ?? 0) >= 8;
    return {
      breakfast: build((r, d) => r.type === 'Breakfast' && (d.kcal ?? 0) >= 120 && (d.protein ?? 0) >= 5),
      main: build((r, d) => (r.type === 'Mains' || r.type === 'Soups & stews' || (r.type === 'Salads & sides' && (d.protein ?? 0) >= 15)) && mealOk(d)),
    };
  }, [library, likes, enjoy, fancy, goal, prefs]); // eslint-disable-line react-hooks/exhaustive-deps

  /** The next idea for a slot that isn't already picked, keeping proteins and countries varied. */
  const nextFor = (slot: Slot, taken: Pick[], after?: string): Dish | null => {
    const pool = slot === 'breakfast' ? ranked.breakfast : ranked.main;
    const used = new Set(taken.map((p) => p.dish?.key));
    const count = (f: (d: Dish) => string, v: string) => taken.filter((p) => p.dish && f(p.dish) === v).length;
    const startAt = after ? pool.findIndex((d) => d.key === after) + 1 : 0;
    const order = [...pool.slice(startAt), ...pool.slice(0, startAt)];
    return order.find((d) => !used.has(d.key) && count((x) => x.main, d.main) < 2 && count((x) => x.country ?? '', d.country ?? '') < 2)
      ?? order.find((d) => !used.has(d.key)) ?? null;
  };

  const suggest = () => {
    const out: Pick[] = [];
    for (const day of dayList) for (const slot of SLOTS.map((s) => s.id).filter((s) => slots.includes(s))) {
      out.push({ slot, day, dish: goal === 'specific' ? null : nextFor(slot, out), on: goal !== 'specific' });
    }
    setPicks(out);
  };
  const swap = (i: number) => setPicks((ps) => ps.map((p, j) => (j === i ? { ...p, dish: nextFor(p.slot, ps, p.dish?.key) ?? p.dish, on: true } : p)));
  const swapUnticked = () => { haptic(); setPicks((ps) => { const out = [...ps]; out.forEach((p, i) => { if (!p.on || !p.dish) out[i] = { ...p, dish: nextFor(p.slot, out, p.dish?.key) ?? p.dish, on: true }; }); return out; }); };
  const chosen = picks.filter((p) => p.on && p.dish);
  const label = (p: Pick) => `${p.dish!.name} · ${formatDay(p.day, { weekday: 'short' })} ${p.slot}`;
  const items = useMemo(() => {
    let out: GroceryItem[] = [];
    for (const p of chosen) out = mergeItems(out, recipeNeeds(p.dish!.name, p.dish!.ingredients, p.dish!.servingGrams, people, p.dish!.yieldGrams, label(p)));
    return applyPantry(out, pantry).filter((x) => !removed.includes(x.name));
  }, [picks, people, pantry, removed]); // eslint-disable-line react-hooks/exhaustive-deps

  const savePantry = () => {
    const now = Date.now();
    const keep = pantry.filter((p) => !(p.name in have));
    const ticked: PantryItem[] = Object.entries(have).filter(([, v]) => v.on).map(([n, v]) => ({ id: pantry.find((p) => p.name === n)?.id ?? crypto.randomUUID(), name: n, updatedAt: now, ...(Number(v.qty) > 0 && { qty: Number(v.qty) * (v.unit === 'g' && /kg$/i.test(v.qty) ? 1000 : 1), unit: v.unit }) }));
    setPantry([...keep, ...ticked]);
  };

  const finish = () => {
    const meals: ListMeal[] = chosen.map((p) => ({ name: p.dish!.name, food: p.dish!.food, servingGrams: p.dish!.servingGrams, servings: people, day: p.day, meal: p.slot }));
    const g = GOALS.find((x) => x.id === goal)!;
    const l = newList(name.trim() || g.name, 'help', items, { madeFrom: [...new Set(meals.map((m) => m.name))], meals, people, days, goal: g.title, period: days === 7 ? 'week' : 'custom', from: dayList[0], to: dayList[dayList.length - 1] });
    save(l); haptic([10, 30, 10]); setSaved(l); setStep('saved');
  };
  const planMeals = () => {
    if (!saved?.meals) return;
    for (const m of saved.meals) addEntry({ date: m.day!, meal: (m.meal ?? 'dinner') as Meal, food: m.food, grams: Math.round(m.servingGrams), planned: true });
    setPlanned(true); haptic([10, 30, 10]);
    toast(`${saved.meals.length} meal${saved.meals.length === 1 ? '' : 's'} added to your Meal Planner`);
  };

  const back = () => { const order = ['goal', 'prefs', 'pantry', 'meals', 'preview'] as const; const i = order.indexOf(step as (typeof order)[number]); if (i <= 0 || step === 'saved') onBack(); else setStep(order[i - 1]); };
  const stepNo = ['goal', 'prefs', 'pantry', 'meals', 'preview'].indexOf(step);
  const people$ = `${people} ${people === 1 ? 'person' : 'people'}`;

  return (
    <div className="mx-auto max-w-lg animate-fade-up px-5 pb-36" data-testid="help-flow">
      <header className="pt-safe flex items-center gap-3 pb-2">
        <button onClick={back} className="grid h-11 w-11 place-items-center rounded-full bg-surface" aria-label="Back"><ArrowLeft size={20} /></button>
        {stepNo >= 0 && <div className="flex flex-1 justify-center gap-1.5" aria-label={`Step ${stepNo + 1} of 5`}>{[0, 1, 2, 3, 4].map((i) => <span key={i} className={cx('h-1.5 w-7 rounded-full', i <= stepNo ? 'bg-accent' : 'bg-raised')} />)}</div>}
        <span className="w-11" />
      </header>

      {step === 'goal' && (
        <section data-testid="help-step-goal">
          <h1 className="mt-2 text-center text-[24px] font-extrabold tracking-tight">Help me plan my shopping</h1>
          <p className="mt-1 text-center text-[14px] text-silver">Tell us what you need and we’ll suggest meals and make your grocery list.</p>
          <p className="mt-6 text-[15px] font-semibold">What are you shopping for?</p>
          <div className="mt-2 space-y-2">
            {GOALS.map((g) => (
              <button key={g.id} onClick={() => { haptic(); setGoal(g.id); }} aria-pressed={goal === g.id} className={cx('card flex w-full items-center gap-3 p-4 text-left', goal === g.id && 'ring-2 ring-accent')} data-testid={`help-goal-${g.id}`}>
                <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{g.title}</span><span className="block text-[13px] text-silver">{g.sub}</span></span>
                <span className={cx('grid h-6 w-6 place-items-center rounded-full border-2', goal === g.id ? 'border-accent bg-accent text-black' : 'border-line')}>{goal === g.id && <Check size={13} strokeWidth={3} />}</span>
              </button>
            ))}
          </div>
          {goal === 'describe' && <textarea value={fancy} onChange={(e) => setFancy(e.target.value)} rows={2} maxLength={200} placeholder="e.g. spicy chicken, pasta, something with rice and beans" className="field mt-3 !h-auto py-3" aria-label="What do you fancy?" data-testid="help-fancy" />}
          <button onClick={() => { haptic(); setStep('prefs'); }} disabled={goal === 'describe' && !fancy.trim()} className="btn-primary mt-5 w-full" data-testid="help-next">Next</button>
          <Link to="/coach?view=plan" className="mt-4 block text-center text-[13px] font-semibold text-accent">Prefer a full day-by-day plan? Make a meal plan in Coach</Link>
        </section>
      )}

      {step === 'prefs' && (
        <section data-testid="help-step-prefs">
          <h1 className="mt-2 text-center text-[22px] font-extrabold tracking-tight">Your preferences</h1>
          <p className="mt-5 text-[15px] font-semibold">How many people are you cooking for?</p>
          <div className="mt-2 flex items-center justify-between rounded-2xl bg-surface p-2" style={{ boxShadow: 'var(--shadow)' }}>
            <button onClick={() => setPeople((n) => Math.max(1, n - 1))} className="grid h-10 w-10 place-items-center rounded-full bg-raised" aria-label="Fewer people"><Minus size={16} /></button>
            <span className="num text-[18px] font-bold" data-testid="help-people">{people}</span>
            <button onClick={() => setPeople((n) => Math.min(12, n + 1))} className="grid h-10 w-10 place-items-center rounded-full bg-raised" aria-label="More people"><Plus size={16} /></button>
          </div>
          <p className="mt-5 text-[15px] font-semibold">How many days do you want to plan for?</p>
          <div className="mt-2 grid grid-cols-4 gap-2">{[3, 5, 7, 14].map((d) => <button key={d} onClick={() => setDays(d)} aria-pressed={days === d} className={cx('chip !h-11 justify-center text-[14px]', days === d && 'chip-on')} data-testid={`help-days-${d}`}>{d} days</button>)}</div>
          <p className="mt-5 text-[15px] font-semibold">Which meals?</p>
          <div className="mt-2 grid grid-cols-3 gap-2">{SLOTS.map((s) => <button key={s.id} onClick={() => setSlots((x) => (x.includes(s.id) ? (x.length > 1 ? x.filter((y) => y !== s.id) : x) : [...x, s.id]))} aria-pressed={slots.includes(s.id)} className={cx('chip !h-11 justify-center text-[14px]', slots.includes(s.id) && 'chip-on')} data-testid={`help-slot-${s.id}`}>{s.label}</button>)}</div>
          <p className="mt-5 text-[15px] font-semibold">Any dietary preferences?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {DIETS.map((d) => <button key={d} onClick={() => setDiets((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x.filter((y) => !(DIET_OF[d] && DIET_OF[y])), d]))} aria-pressed={diets.includes(d)} className={cx('chip !h-10 text-[14px]', diets.includes(d) && 'chip-on')}>{diets.includes(d) && <Check size={14} />} {d}</button>)}
            <button onClick={() => setDiets([])} aria-pressed={!diets.length} className={cx('chip !h-10 text-[14px]', !diets.length && 'chip-on')}>None</button>
          </div>
          {allergies.length > 0 && <p className="mt-3 flex items-start gap-2 rounded-2xl bg-raised px-3 py-2.5 text-[13px] text-silver"><ShieldCheck size={16} className="mt-0.5 shrink-0 text-accent" /><span><b className="text-ink">Always left out: {allergies.join(', ')}.</b> Your allergies come from your profile. <Link to="/profile?edit=1" className="font-semibold text-accent">Change</Link></span></p>}
          <label className="mt-4 block text-[15px] font-semibold">Anything else to avoid? <span className="font-normal text-dim">(optional)</span>
            <input value={avoidText} onChange={(e) => setAvoidText(e.target.value)} placeholder="e.g. fish, mushrooms, pork" className="field mt-1.5" data-testid="help-avoid" />
          </label>
          <label className="mt-4 block text-[15px] font-semibold">Foods you enjoy <span className="font-normal text-dim">(optional)</span>
            <input value={enjoy} onChange={(e) => setEnjoy(e.target.value)} placeholder="e.g. chicken, rice, spicy food" className="field mt-1.5" data-testid="help-enjoy" />
          </label>
          <p className="mt-4 text-[15px] font-semibold">Cuisines you like</p>
          <div className="mt-2 flex flex-wrap gap-2">{CUISINES.map((c) => <button key={c} onClick={() => setLikes((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]))} aria-pressed={likes.includes(c)} className={cx('chip !h-9 text-[13px]', likes.includes(c) && 'chip-on')}>{c}</button>)}</div>
          <p className="mt-3 text-[12px] text-dim">Just for this list: your profile stays as it is.</p>
          <button onClick={() => { haptic(); setStep('pantry'); }} className="btn-primary mt-5 w-full" data-testid="help-next">Next</button>
        </section>
      )}

      {step === 'pantry' && <PantryStep have={have} setHave={setHave} onNext={() => { savePantry(); suggest(); setStep('meals'); haptic(); }} />}

      {step === 'meals' && (
        <section data-testid="help-step-meals">
          <h1 className="mt-2 text-center text-[22px] font-extrabold tracking-tight">{goal === 'specific' ? 'Choose your meals' : 'Meal suggestions'}</h1>
          <p className="mt-1 text-center text-[14px] text-silver">{goal === 'specific' ? 'Pick a recipe for each meal, or remove the ones you don’t need.' : 'Pick the meals you’d like to cook. You can swap, remove or add more.'} {people$} · {days} days.</p>
          {!library ? <p className="card mt-4 p-4 text-[14px] text-silver">Loading recipes…</p> : (
            <ul className="mt-4 space-y-2" data-testid="help-options">
              {picks.map((p, i) => (
                <li key={`${p.day}-${p.slot}-${i}`} className={cx('card flex items-center gap-3 p-2.5 pr-3', !p.on && 'opacity-60')} data-testid="help-option">
                  {p.dish ? <FoodVisual name={p.dish.name} size={56} dish /> : <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-raised text-dim"><Search size={18} /></span>}
                  <button onClick={() => setChooseFor(i)} className="min-w-0 flex-1 text-left">
                    <span className="block text-[12px] font-semibold uppercase tracking-wide text-silver">{formatDay(p.day, { weekday: 'short' })} · {p.slot}</span>
                    <span className="block truncate text-[15px] font-semibold">{p.dish ? p.dish.name : 'Choose a recipe'}</span>
                    {p.dish && <span className="block truncate text-[12px] text-silver">{[!hideKcal && p.dish.kcal != null ? `${p.dish.kcal} kcal` : '', p.dish.protein != null ? `${p.dish.protein} g protein` : 'protein unknown', 'a serving'].filter(Boolean).join(' · ')}</span>}
                  </button>
                  {p.dish && goal !== 'specific' && <button onClick={() => { haptic(); swap(i); }} className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-raised" aria-label={`Swap ${p.dish.name}`} data-testid="help-swap"><Repeat size={15} /></button>}
                  {p.dish && <button onClick={() => { haptic(); setPicks((ps) => ps.map((x, j) => (j === i ? { ...x, on: !x.on } : x))); }} role="checkbox" aria-checked={p.on} aria-label={`Keep ${p.dish.name}`} className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-lg border-2', p.on ? 'border-accent bg-accent text-black' : 'border-line')} data-testid="help-keep">{p.on && <Check size={15} strokeWidth={3} />}</button>}
                  {!p.dish && <button onClick={() => setPicks((ps) => ps.filter((_, j) => j !== i))} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-dim" aria-label="Remove this meal"><X size={16} /></button>}
                </li>
              ))}
            </ul>
          )}
          <button onClick={() => setChooseFor('new')} className="btn-ghost mt-3 w-full !h-11 text-[14px]" data-testid="help-add-meal"><Plus size={16} /> Add a meal</button>
          <div className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-lg gap-2 px-5 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3" style={{ background: 'linear-gradient(to top, var(--bg) 70%, transparent)' }}>
            {goal !== 'specific' && <button onClick={swapUnticked} className="btn-ghost !h-14 flex-1 text-[14px]" data-testid="help-swap-all"><Repeat size={16} /> Swap unticked</button>}
            <button disabled={!chosen.length} onClick={() => { haptic([10, 30, 10]); setRemoved([]); setName(GOALS.find((g) => g.id === goal)!.name); setStep('preview'); }} className="btn-primary !h-14 flex-1" data-testid="help-make-list">Generate list</button>
          </div>
          <DishPicker open={chooseFor != null} onClose={() => setChooseFor(null)} library={library} mine={mine} fits={fits}
            onPick={(d) => { setPicks((ps) => (chooseFor === 'new' ? [...ps, { slot: 'dinner', day: dayList[Math.min(dayList.length - 1, ps.filter((x) => x.slot === 'dinner').length % dayList.length)], dish: d, on: true }] : ps.map((x, j) => (j === chooseFor ? { ...x, dish: d, on: true } : x)))); setChooseFor(null); }} />
        </section>
      )}

      {step === 'preview' && (
        <section data-testid="help-step-preview">
          <h1 className="mt-2 text-center text-[22px] font-extrabold tracking-tight">Your shopping list preview</h1>
          <p className="mt-1 text-center text-[14px] text-silver">Ingredients for {chosen.length} meal{chosen.length === 1 ? '' : 's'} · {people$} (after pantry items)</p>
          <label className="mt-4 block text-[14px] font-semibold">List name
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="field mt-1.5" data-testid="save-list-name" />
          </label>
          <p className="mt-2 text-[13px] text-silver">Shopping for {formatDay(dayList[0], { day: 'numeric', month: 'short' })} – {formatDay(dayList[dayList.length - 1], { day: 'numeric', month: 'short' })} · created {formatDay(start, { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          <div className="mt-3 space-y-2">
            {grouped(items).map((g) => (
              <details key={g.aisle} open className="card px-4 py-3" data-testid="preview-group">
                <summary className="cursor-pointer list-none text-[15px] font-bold">{g.aisle} ({g.items.length})</summary>
                <ul className="mt-1 divide-y divide-line">
                  {g.items.map((x) => (
                    <li key={x.id} className="flex items-center gap-2 py-2 text-[14px]">
                      <span className="min-w-0 flex-1"><span className={cx('block truncate font-semibold', x.atHome && 'text-silver line-through')}>{x.name}</span>{x.from && x.from.length > 1 && <span className="block truncate text-[12px] text-dim">For {x.from.length} meals</span>}</span>
                      {x.atHome ? <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[12px] font-semibold text-accent">In pantry ✓</span>
                        : <span className="num shrink-0 text-right text-[13px]"><span className="block font-semibold">{everyday(x) ?? fmtQty({ qty: toBuy(x), unit: x.unit })}</span>{everyday(x) && <span className="block text-[11px] text-dim">{fmtQty({ qty: toBuy(x), unit: x.unit })}</span>}</span>}
                      <button onClick={() => setRemoved((r) => [...r, x.name])} className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-dim" aria-label={`Leave ${x.name} off the list`}><Trash2 size={14} /></button>
                    </li>
                  ))}
                </ul>
              </details>
            ))}
          </div>
          <p className="mt-3 text-center text-[12px] text-dim">Amounts come from each recipe’s measured ingredients, for {people$}. “About” counts are typical sizes.</p>
          <div className="fixed inset-x-0 bottom-0 z-30 mx-auto flex max-w-lg gap-2 px-5 pb-[calc(env(safe-area-inset-bottom)+16px)] pt-3" style={{ background: 'linear-gradient(to top, var(--bg) 70%, transparent)' }}>
            <button onClick={() => setStep('meals')} className="btn-ghost !h-14 flex-1 text-[14px]">Edit meals</button>
            <button onClick={finish} className="btn-primary !h-14 flex-1" data-testid="save-list-confirm">Save to Grocery List</button>
          </div>
        </section>
      )}

      {step === 'saved' && saved && (
        <section className="pt-6 text-center" data-testid="help-step-saved">
          <span className="mx-auto grid h-20 w-20 place-items-center rounded-full bg-accent text-black"><CircleCheck size={40} /></span>
          <h1 className="mt-4 text-[24px] font-extrabold tracking-tight">Shopping list saved!</h1>
          <p className="mx-auto mt-1 max-w-xs text-[14px] text-silver">“{saved.name}” is in your Grocery List. You can view, edit and tick off items any time.</p>
          <ul className="card mx-auto mt-5 divide-y divide-line px-4 text-left text-[15px]">
            <li className="py-3">{saved.meals?.length ?? 0} meals</li><li className="py-3">{people$}</li><li className="py-3">{days} days</li><li className="py-3">{saved.items.length} items</li>
          </ul>
          <button onClick={() => onView(saved.id)} className="btn-primary mt-5 w-full" data-testid="help-view-list">View Grocery List</button>
          {!planned
            ? <button onClick={planMeals} className="btn-ghost mt-2 w-full" data-testid="help-plan-meals">Add these meals to my Meal Planner</button>
            : <Link to="/coach?view=plan&sub=week" className="btn-ghost mt-2 w-full" data-testid="help-planned"><Check size={16} /> Added to your planner · View</Link>}
          <p className="mt-1 text-[12px] text-dim">Planned meals show in your diary and only count when you confirm you ate them.</p>
          <button onClick={() => { setStep('goal'); setPicks([]); setSaved(null); setPlanned(false); }} className="mt-4 text-[14px] font-semibold text-accent">Plan another list</button>
        </section>
      )}
    </div>
  );
}

/** Step 3: tick what's already at home (optionally how much); only the rest goes on the list. */
function PantryStep({ have, setHave, onNext }: { have: Record<string, { on: boolean; qty: string; unit: GroceryUnit }>; setHave: (f: (h: Record<string, { on: boolean; qty: string; unit: GroceryUnit }>) => Record<string, { on: boolean; qty: string; unit: GroceryUnit }>) => void; onNext: () => void }) {
  const [q, setQ] = useState('');
  const names = Object.keys(have).filter((n) => !q.trim() || n.toLowerCase().includes(q.trim().toLowerCase()));
  const add = () => { const n = q.trim().replace(/^./, (c) => c.toUpperCase()); if (!n) return; setHave((h) => ({ ...h, [n]: { on: true, qty: '', unit: 'g' } })); setQ(''); };
  return (
    <section data-testid="help-step-pantry">
      <h1 className="mt-2 text-center text-[22px] font-extrabold tracking-tight">Check your pantry</h1>
      <p className="mt-1 text-center text-[14px] text-silver">Tick what you already have at home. Add an amount if you like: we’ll only list what’s missing.</p>
      <form className="mt-4 flex items-center gap-2 rounded-full bg-surface px-4" style={{ boxShadow: 'var(--shadow)' }} onSubmit={(e) => { e.preventDefault(); add(); }}>
        <Search size={16} className="text-dim" /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search or add to your pantry" className="h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none" aria-label="Search pantry" />
        {q.trim() && !Object.keys(have).some((n) => n.toLowerCase() === q.trim().toLowerCase()) && <button className="text-[14px] font-semibold text-accent">Add</button>}
      </form>
      <ul className="card mt-3 divide-y divide-line px-3">
        {names.map((n) => {
          const v = have[n];
          return (
            <li key={n} className="flex items-center gap-3 py-2.5" data-testid="pantry-row">
              <button onClick={() => setHave((h) => ({ ...h, [n]: { ...v, on: !v.on } }))} role="checkbox" aria-checked={v.on} aria-label={`Have ${n}`} className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-lg border-2', v.on ? 'border-accent bg-accent text-black' : 'border-line')}>{v.on && <Check size={15} strokeWidth={3} />}</button>
              <FoodVisual name={n} size={36} />
              <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{n}</span>
              {v.on && (
                <span className="flex items-center gap-1">
                  <input inputMode="decimal" value={v.qty} onChange={(e) => setHave((h) => ({ ...h, [n]: { ...v, qty: e.target.value.replace(/[^\d.]/g, '') } }))} placeholder="Amount" className="field !h-9 !w-[4.5rem] !px-2 !py-0 text-center text-[13px]" aria-label={`How much ${n}`} />
                  <select value={v.unit} onChange={(e) => setHave((h) => ({ ...h, [n]: { ...v, unit: e.target.value as GroceryUnit } }))} className="field !h-9 !w-auto !px-2 !py-0 text-[13px]" aria-label={`Unit for ${n}`}><option value="g">g</option><option value="ml">ml</option><option value="pcs">pcs</option></select>
                </span>
              )}
            </li>
          );
        })}
      </ul>
      <button onClick={onNext} className="btn-primary mt-5 w-full" data-testid="help-next">Next</button>
    </section>
  );
}

/** Pick any recipe: the library (search) or the person's own. */
function DishPicker({ open, onClose, library, mine, fits, onPick }: { open: boolean; onClose: () => void; library: IndexedRecipe[] | null; mine: Dish[]; fits: (d: Dish) => boolean; onPick: (d: Dish) => void }) {
  const [q, setQ] = useState('');
  useEffect(() => { if (open) setQ(''); }, [open]);
  const term = q.trim().toLowerCase();
  const own = mine.filter((d) => !term || d.name.toLowerCase().includes(term));
  const found = useMemo(() => (library && term.length > 1 ? library.filter((r) => r.name.toLowerCase().includes(term)).slice(0, 40).map(dishOf).filter(fits).slice(0, 15) : []), [library, term]); // eslint-disable-line react-hooks/exhaustive-deps
  const row = (d: Dish, tag?: string) => (
    <li key={d.key}><button onClick={() => { haptic(); onPick(d); }} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left active:bg-raised" data-testid="dish-pick">
      <FoodVisual name={d.name} size={44} dish />
      <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{d.name}</span><span className="block truncate text-[12px] text-silver">{[tag, d.country, d.protein != null ? `${d.protein} g protein a serving` : ''].filter(Boolean).join(' · ')}</span></span>
      <Plus size={16} className="text-accent" />
    </button></li>
  );
  return (
    <Sheet open={open} onClose={onClose} title="Choose a recipe">
      <div className="px-5" data-testid="dish-picker">
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search 12,000+ recipes" className="field" aria-label="Search recipes" />
        <ul className="mt-3 space-y-1">
          {own.map((d) => row(d, 'Your recipe'))}
          {found.map((d) => row(d))}
        </ul>
        {term.length > 1 && !found.length && !own.length && <p className="mt-3 text-[14px] text-silver">No recipes match “{q.trim()}” that fit your preferences.</p>}
        {term.length <= 1 && !own.length && <p className="mt-3 text-[14px] text-silver">Type a dish, like “chicken curry” or “pasta”.</p>}
      </div>
    </Sheet>
  );
}

