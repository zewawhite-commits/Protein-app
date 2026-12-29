import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { goBack } from '@/lib/back';
import { ArrowLeft, ChevronRight, Loader2, Search } from 'lucide-react';
import { useAllFoods, useDay } from '@/lib/hooks';
import { closeGap, regionFor, stapleProteins } from '@/lib/plantCoach';

import { fitsDiet, plantLevel } from '@/lib/goals';
import { foodAllergens } from '@/lib/allergens';
import { searchFoods, splitName } from '@/lib/foods';
import { PLANT_GROUPS, plantProtein, servingOf, type PlantPick } from '@/lib/plantProtein';
import { COUNTRY_DISHES } from '@/data/countryDishes';
import { todayKey } from '@/lib/dates';
import { useStore } from '@/store/useStore';
import { useAvoid } from '@/components/Allergy';
import { FoodVisual } from '@/components/FoodIcon';
import { FoodSheet } from '@/components/FoodSheet';
import { Segmented, cx, fmt } from '@/components/ui';
import type { Food } from '@/lib/types';

type Tab = 'coach' | 'protein' | 'dishes' | 'guide';
const REGIONS = ['Africa', 'Asia', 'Europe', 'North America & Caribbean', 'South America', 'Oceania'] as const;
const REGION_LABEL: Record<string, string> = { 'North America & Caribbean': 'Americas & Caribbean', 'South America': 'Latin America' };

/** Dish name (lower case) → region, from the country dish lists. Vegan / vegetarian versions use their original dish. */
const DISH_REGION = new Map<string, string>(Object.values(COUNTRY_DISHES).flatMap((v) => v.dishes.map((d) => [d.toLowerCase(), v.region] as const)));
const regionOf = (f: Food) => {
  const n = f.name.split(' (')[0].toLowerCase();
  const base = n.replace(/^(vegan|vegetarian) /, '').replace(/, served with .*$/, '');
  const fromNote = /version of ([^)]+)\)/.exec(f.sourceNote ?? '')?.[1]?.toLowerCase();
  return DISH_REGION.get(n) ?? DISH_REGION.get(base) ?? (fromNote ? DISH_REGION.get(fromNote) : undefined);
};

/** Plant-based hub (Free): protein finder, vegan and vegetarian dishes from every region, and a beginner guide. */
export default function Plants() {
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'coach';
  const setTab = (t: Tab) => setParams({ tab: t }, { replace: true });
  const foods = useAllFoods();
  const [open, setOpen] = useState<Food | null>(null);
  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-16">
      <header className="pt-safe flex items-center gap-3 pb-3">
        <button onClick={() => goBack(nav)} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }} aria-label="Back"><ArrowLeft size={20} /></button>
        <h1 className="text-[24px] font-extrabold tracking-tight">Plant-based</h1>
      </header>
      <Segmented<Tab> full value={tab} onChange={setTab} options={[{ value: 'coach', label: 'Coach' }, { value: 'protein', label: 'Protein' }, { value: 'dishes', label: 'Dishes' }, { value: 'guide', label: 'Guide' }]} />
      {!foods && tab !== 'guide' ? <p className="mt-8 flex items-center justify-center gap-2 text-sm text-silver"><Loader2 size={16} className="animate-spin" /> Loading foods…</p>
        : tab === 'coach' ? <ProteinCoach onPick={setOpen} />
        : tab === 'protein' ? <ProteinFinder foods={foods!} onPick={setOpen} />
        : tab === 'dishes' ? <WorldDishes foods={foods!} onPick={setOpen} />
        : <Guide onTab={setTab} />}
      <FoodSheet food={open} date={todayKey()} onClose={() => setOpen(null)} onSwitchFood={setOpen} />
    </div>
  );
}

function Row({ food, line, onPick }: { food: Food; line: React.ReactNode; onPick: (f: Food) => void }) {
  const { title, detail } = splitName(food.name);
  return (
    <button onClick={() => onPick(food)} className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left transition active:bg-raised">
      <FoodVisual name={food.name} category={food.category} size={44} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{title}</span>
        {detail && <span className="block truncate text-[12px] text-dim">{detail}</span>}
        <span className="block text-[13px] text-silver">{line}</span>
      </span>
    </button>
  );
}

/** Plant Protein Coach: today's protein gap closed with cheap staples from the person's region. Free. */
function ProteinCoach({ onPick }: { onPick: (f: Food) => void }) {
  const profile = useStore((s) => s.profile);
  const { totals, goal } = useDay(todayKey());
  const diet = profile?.diet;
  const picks = useMemo(() => stapleProteins(profile?.country, diet, (q) => searchFoods(q, { limit: 6 })), [profile?.country, diet]);
  const gap = Math.max(0, Math.round(goal - totals.protein));
  const plan = closeGap(gap, picks);
  const planned = plan.reduce((a, p) => a + p.protein, 0);
  const region = regionFor(profile?.country);
  return (
    <section className="mt-4 space-y-4" data-testid="protein-coach">
      <div className="card p-5">
        <p className="text-[15px] font-semibold text-silver">Today’s protein</p>
        <p className="mt-1"><span className="num text-[34px] font-extrabold">{fmt(totals.protein, 0)}</span> <span className="text-silver">of {fmt(goal, 0)} g</span></p>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-raised"><div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (totals.protein / (goal || 1)) * 100)}%` }} /></div>
        {gap > 0 ? (
          <>
            <p className="mt-4 text-[15px]"><b>{gap} g to go.</b> One way to get there with {plantLevel(diet) === 'vegetarian' ? 'vegetarian' : 'plant'} staples that are usually cheap in {profile?.country || region}:</p>
            <ul className="mt-2 divide-y divide-line">
              {plan.map((p) => (
                <li key={p.food.id}><button onClick={() => onPick(p.food)} className="flex w-full items-center gap-3 py-2.5 text-left">
                  <FoodVisual name={p.food.name} category={p.food.category} size={40} />
                  <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{splitName(p.food.name).title}</span><span className="block text-[13px] text-silver">{p.serving.label}{p.kcal != null ? ` · ${fmt(p.kcal, 0)} kcal` : ''}</span></span>
                  <span className="num shrink-0 font-bold">+{fmt(p.protein, 0)} g</span>
                </button></li>
              ))}
            </ul>
            <p className="mt-2 text-[13px] text-silver">That adds about {fmt(planned, 0)} g. Tap any food to log it or change the amount. Spread protein across your meals; mixing beans, grains, nuts and soy over the day covers all the amino acids you need.</p>
          </>
        ) : <p className="mt-3 text-[15px] font-semibold text-accent">You’ve reached today’s protein target. Nice work.</p>}
      </div>
      <div className="card p-5">
        <p className="text-[17px] font-bold">Affordable protein near you</p>
        <p className="mt-1 text-[14px] text-silver">Everyday staples in {region}, most protein per serving first. Dried beans and lentils, peanuts, oats and soy are usually the cheapest protein per gram anywhere.</p>
        <ul className="mt-2 divide-y divide-line">
          {picks.map((p) => (
            <li key={p.food.id}><button onClick={() => onPick(p.food)} className="flex w-full items-center gap-3 py-2.5 text-left">
              <span className="min-w-0 flex-1"><span className="block truncate text-[15px] font-semibold">{splitName(p.food.name).title}</span><span className="block text-[13px] text-silver">{p.serving.label}</span></span>
              <span className="num shrink-0 text-[14px]"><b>{fmt(p.protein, 0)} g</b> protein</span>
            </button></li>
          ))}
        </ul>
      </div>
      <Link to="/coach" className="card flex items-center justify-between p-4 text-[15px] font-semibold">Ask the coach, e.g. “How do I get 100 g of protein without meat?”<ChevronRight size={18} className="text-dim" /></Link>
    </section>
  );
}

function ProteinFinder({ foods, onPick }: { foods: Food[]; onPick: (f: Food) => void }) {
  const avoid = useAvoid();
  const [group, setGroup] = useState<string>('all');
  const [by, setBy] = useState<'per100' | 'serving'>('per100');
  const [shown, setShown] = useState(40);
  const all = useMemo(() => plantProtein(foods).filter((p) => p.group !== 'dishes' && !foodAllergens(p.food, avoid).length), [foods, avoid]);
  const list = useMemo(() => {
    const l = group === 'all' ? all : all.filter((p) => p.group === group);
    return by === 'serving' ? [...l].sort((a, b) => b.perServing - a.perServing) : l;
  }, [all, group, by]);
  return (
    <section className="mt-4" data-testid="protein-finder">
      <p className="text-[14px] leading-relaxed text-silver">Plant foods ranked by protein, from official food tables. Tap one to log it or change the amount.</p>
      <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5">
        {[{ id: 'all', label: 'All' }, ...PLANT_GROUPS].map((g) => <button key={g.id} onClick={() => { setGroup(g.id); setShown(40); }} className={cx('chip shrink-0', group === g.id && 'chip-on')}>{g.label}</button>)}
      </div>
      <div className="mt-3"><Segmented<'per100' | 'serving'> value={by} onChange={setBy} options={[{ value: 'per100', label: 'Per 100 g' }, { value: 'serving', label: 'Per serving' }]} /></div>
      <div className="card mt-3 p-2">
        {list.length === 0 ? <p className="p-4 text-sm text-silver">Nothing here that fits your allergies.</p> : list.slice(0, shown).map((p) => (
          <Row key={p.food.id} food={p.food} onPick={onPick} line={<><b className="text-ink">{fmt(by === 'per100' ? p.per100 : p.perServing, 1)} g protein</b> {by === 'per100' ? 'per 100 g' : `per ${p.serving.label}`} · {by === 'per100' ? `${fmt(p.perServing, 1)} g per ${p.serving.label}` : `${fmt(p.per100, 1)} g per 100 g`}</>} />
        ))}
      </div>
      {list.length > shown && <button onClick={() => setShown((n) => n + 40)} className="btn-ghost mt-3 w-full !h-11 text-sm">Show more ({list.length - shown} left)</button>}
    </section>
  );
}

function WorldDishes({ foods, onPick }: { foods: Food[]; onPick: (f: Food) => void }) {
  const diet = useStore((s) => s.profile?.diet);
  const avoid = useAvoid();
  const [level, setLevel] = useState<'vegan' | 'vegetarian'>(plantLevel(diet) ?? 'vegan');
  const [region, setRegion] = useState<string>('all');
  const [sort, setSort] = useState<'protein' | 'name'>('protein');
  const [q, setQ] = useState('');
  const [shown, setShown] = useState(40);
  // Diets like lacto- or ovo-vegetarian are stricter than plain vegetarian: keep them.
  const rule = level === 'vegetarian' && diet && plantLevel(diet) === 'vegetarian' ? diet : level;
  const all = useMemo(() => foods.filter((f) => f.source === 'recipe' && fitsDiet(f, rule) && !foodAllergens(f, avoid).length).map((f) => ({ f, region: regionOf(f) })), [foods, rule, avoid]);
  const list = useMemo(() => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    const l = all.filter((x) => (region === 'all' || x.region === region) && words.every((w) => x.f.name.toLowerCase().includes(w)));
    return sort === 'protein' ? l.sort((a, b) => (b.f.per100.protein ?? 0) - (a.f.per100.protein ?? 0)) : l.sort((a, b) => a.f.name.localeCompare(b.f.name));
  }, [all, region, q, sort]);
  return (
    <section className="mt-4" data-testid="world-dishes">
      <p className="text-[14px] leading-relaxed text-silver">{all.length.toLocaleString()} {level} dishes from around the world, including traditional dishes that are naturally plant-based. Numbers come from their measured ingredients.</p>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Segmented<'vegan' | 'vegetarian'> value={level} onChange={(v) => { setLevel(v); setShown(40); }} options={[{ value: 'vegan', label: 'Vegan' }, { value: 'vegetarian', label: 'Vegetarian' }]} />
        <Segmented<'protein' | 'name'> value={sort} onChange={setSort} options={[{ value: 'protein', label: 'Most protein' }, { value: 'name', label: 'A–Z' }]} />
      </div>
      <div className="no-scrollbar -mx-5 mt-3 flex gap-2 overflow-x-auto px-5">
        {['all', ...REGIONS].map((r) => <button key={r} onClick={() => { setRegion(r); setShown(40); }} className={cx('chip shrink-0', region === r && 'chip-on')}>{r === 'all' ? 'All regions' : REGION_LABEL[r] ?? r}</button>)}
      </div>
      <label className="mt-3 flex h-11 items-center gap-2 rounded-full bg-surface px-4" style={{ boxShadow: 'var(--shadow)' }}>
        <Search size={16} className="text-dim" />
        <input value={q} onChange={(e) => { setQ(e.target.value); setShown(40); }} placeholder="Search dishes, e.g. jollof, dal, tofu" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" />
      </label>
      <div className="card mt-3 p-2">
        {list.length === 0 ? <p className="p-4 text-sm text-silver">No dishes match. Try another region or word.</p> : list.slice(0, shown).map(({ f }) => {
          const s = servingOf(f);
          return <Row key={f.id} food={f} onPick={onPick} line={<><b className="text-ink">{fmt(((f.per100.protein ?? 0) * s.grams) / 100, 0)} g protein</b> per {s.label}{f.per100.kcal != null && <> · {fmt((f.per100.kcal * s.grams) / 100, 0)} kcal</>}</>} />;
        })}
      </div>
      {list.length > shown && <button onClick={() => setShown((n) => n + 40)} className="btn-ghost mt-3 w-full !h-11 text-sm">Show more ({list.length - shown} left)</button>}
    </section>
  );
}

const GUIDE: [string, React.ReactNode][] = [
  ['Starting out', <>Change one meal at a time. Many dishes you already know are plant-based or easy to switch: beans and plantain, dal with rice, chana masala, falafel, mapo tofu without pork, black beans and rice. Set your eating style in <b>Settings → How you eat</b> and search, suggestions, recipes and plans will follow it.</>],
  ['Build a balanced plate', <>Half vegetables and fruit, a quarter whole grains or starchy foods (rice, yam, bread, pasta, potatoes), and a quarter protein (beans, lentils, chickpeas, tofu, tempeh, seitan, peas, nuts or seeds). Add a little healthy fat such as oil, avocado, nuts or seeds.</>],
  ['Plant protein', <>Legumes (beans, lentils, chickpeas, peas), soy (tofu, tempeh, edamame, soy milk), seitan, nuts and seeds, and grains like quinoa all add up. Eating a mix across the day gives you all the amino acids you need; they don’t have to be in the same meal. Use the <b>Protein finder</b> tab to compare foods.</>],
  ['Combining food groups', <>Classic pairs work well: rice and beans, hummus and pita, dal and roti, peanut stew with rice, tofu with noodles, beans with maize (as in githeri). Add vitamin C foods (peppers, tomatoes, citrus) to plant iron sources to help absorption.</>],
  ['Nutrients to pay attention to', <>Vitamin B12 (vegans need fortified foods or a supplement), iron, calcium, vitamin D, zinc, iodine, omega-3 and, for some, protein. The <b>Insights</b> page shows how your logged food compares; it can’t diagnose a deficiency, so talk to a doctor or dietitian about tests or supplements.</>],
  ['Eating on a budget', <>Dried beans and lentils, chickpeas, oats, rice, maize, cassava, peanuts, seasonal vegetables and frozen veg are some of the cheapest foods per gram of protein. Cook a big pot of beans or stew and use it across several meals.</>],
  ['Hidden animal ingredients', <>Watch for meat or chicken stock, fish sauce, shrimp paste, anchovies (some Worcestershire and Caesar dressings), gelatin, lard, ghee, butter, whey, casein, egg in batter or pasta, and honey (for vegans). When unsure, check the label or ask how it was made.</>],
];

function Guide({ onTab }: { onTab: (t: Tab) => void }) {
  const [open, setOpen] = useState(0);
  return (
    <section className="mt-4 space-y-2" data-testid="plant-guide">
      <p className="text-[14px] leading-relaxed text-silver">A short beginner’s guide to eating vegan or vegetarian. General information, not medical advice.</p>
      {GUIDE.map(([q, a], i) => (
        <div key={q} className="card overflow-hidden">
          <button onClick={() => setOpen(open === i ? -1 : i)} className="flex w-full items-center justify-between gap-3 p-4 text-left text-[16px] font-bold" aria-expanded={open === i}>{q}<span className="text-dim">{open === i ? '−' : '+'}</span></button>
          {open === i && <p className="px-4 pb-4 text-[15px] leading-relaxed text-silver">{a}</p>}
        </div>
      ))}
      <div className="grid grid-cols-2 gap-2 pt-2">
        <button onClick={() => onTab('protein')} className="btn-ghost !h-11 text-sm">Protein finder</button>
        <button onClick={() => onTab('dishes')} className="btn-ghost !h-11 text-sm">World dishes</button>
      </div>
    </section>
  );
}

export type { PlantPick };
