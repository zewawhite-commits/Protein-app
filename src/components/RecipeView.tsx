import { aiAllowed } from '@/lib/aiOk';
import { AllergyTextBanner } from './Allergy';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { handOver } from '@/lib/plateDraft';
import { Bookmark, BookmarkCheck, Check, ChefHat, ChevronRight, Download, Plus, Clock, Lightbulb, Loader2, Search, Trash2, Users } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useFoodDb } from '@/lib/hooks';
import { confidentMatch, splitName } from '@/lib/foods';
import { nutrientsFor } from '@/lib/nutrition';
import { aiHeaders } from '@/lib/premium';
import { todayKey } from '@/lib/dates';
import { MealDateSheet } from './MealDateSheet';
import type { Meal } from '@/lib/types';
import type { Recipe } from '@/lib/recipe';
import { useCoachContext } from '@/pages/Coach';
import { SignInButtons } from './SignIn';
import { PlanBadge } from './PlanBadge';
import { FoodVisual } from './FoodIcon';
import { RecipeLibrary } from './RecipeLibrary';
import { cx, fmt } from './ui';
import { haptic, tappedTwice, toast } from './fx';

/** AI recipes (Plus): AI writes the dish, the database supplies every number. */
export function RecipeView({ aiOnly = false }: { aiOnly?: boolean } = {}) {
  const context = useCoachContext();
  const profile = useStore((s) => s.profile);
  const saved = useStore((s) => s.savedRecipes);
  const saveRecipe = useStore((s) => s.saveRecipe);
  const removeRecipe = useStore((s) => s.removeRecipe);
  // Opened from History (?open=id): show that one; otherwise the latest.
  const first = saved.find((x) => x.id === new URLSearchParams(location.search).get('open')) ?? saved[0];
  const [recipe, setRecipe] = useState<Recipe | null>(first?.recipe ?? null);
  const [savedId, setSavedId] = useState<string | null>(first?.id ?? null);
  const [ask, setAsk] = useState('');
  // Filters people can combine: calories, protein, diet and time.
  const FILTERS = ['Under 500 kcal', '30 g+ protein', 'Vegetarian', 'Vegan', 'Gluten-free', 'Dairy-free', 'Ready in 15 min', 'Ready in 30 min', 'Budget'];
  // Filters picked last time stay picked, so they don't have to choose again.
  const [filters, setFiltersState] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem('nutivili-recipe-filters') ?? '[]'); } catch { return []; } });
  const setFilters = (f: (x: string[]) => string[]) => setFiltersState((x) => { const n = f(x); try { localStorage.setItem('nutivili-recipe-filters', JSON.stringify(n)); } catch { /* storage blocked */ } return n; });
  const [state, setState] = useState<{ busy: boolean; error?: string; premium?: boolean; signIn?: boolean }>({ busy: false });

  const ideas = useMemo(() => {
    const c = profile?.cuisines?.[0];
    const g = profile?.goals?.includes('muscle') ? 'High-protein' : profile?.goals?.includes('fatloss') ? 'Light' : 'Healthy';
    // Each idea has a matching illustration (the label is what's sent to the AI).
    return [
      { label: `${g} dinner in 30 minutes`, art: 'salad' },
      c ? { label: `${c} dish, lighter`, art: 'stew' } : { label: 'Chicken stir-fry', art: 'chicken' },
      { label: 'Meal-prep lunches for 4', art: 'bento' },
      { label: 'Breakfast with eggs', art: 'egg' },
      { label: 'Vegetarian curry', art: 'curry' },
      { label: 'Something with fish', art: 'fish' },
    ];
  }, [profile]);

  async function make(text = ask) {
    haptic();
    setState({ busy: true });
    try {
      await aiAllowed();
      const res = await fetch('/api/recipe', { method: 'POST', headers: await aiHeaders(), body: JSON.stringify({ context, request: filters.length ? `${text || 'Any recipe'}. Must be: ${filters.join(', ')}.` : text }), signal: AbortSignal.timeout(75_000) });
      const isJson = res.headers.get('content-type')?.includes('application/json');
      if (!isJson || res.status === 404 || res.status === 501) throw new Error('Recipes aren’t switched on yet. They work once the AI key is added on the server.');
      const data = (await res.json()) as Recipe & { error?: string };
      if (res.status === 401) return setState({ busy: false, error: data.error, signIn: true });
      if (res.status === 402) return setState({ busy: false, error: data.error, premium: true });
      if (!res.ok) throw new Error(data.error || 'Could not make a recipe.');
      setRecipe(data);
      setSavedId(null);
      setState({ busy: false });
    } catch (e) {
      const slow = (e as Error).name === 'TimeoutError' || (e as Error).name === 'AbortError';
      setState({ busy: false, error: slow ? 'That took too long — tap to try again. Simpler requests are quicker.' : (e as Error).message });
    }
  }

  return (
    <div className="space-y-4 pb-6">
      {!aiOnly && (
        <>
          <div className="grid grid-cols-2 gap-2.5">
            <Link to="/recipe" className="card flex flex-col items-start p-4 transition active:scale-[.98]">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-primary text-on-primary"><Plus size={19} /></span>
              <span className="mt-2.5 font-bold">Add a recipe</span>
            </Link>
            <Link to="/recipe?import=1" className="card flex flex-col items-start p-4 transition active:scale-[.98]">
              <span className="grid h-10 w-10 place-items-center rounded-full bg-primary text-on-primary"><Download size={18} /></span>
              <span className="mt-2.5 font-bold">Import a recipe</span>
            </Link>
          </div>
          <RecipeLibrary />
          <MyRecipes />
        </>
      )}
      <PlanBadge needs="plus" what="Personalised recipes made for your goals" free="2 a month on Free" />
      <section className="card p-5">
        <p className="text-[17px] font-bold tracking-tight">Create a recipe with AI</p>
        <p className="mt-0.5 text-sm text-silver">Tell it what you have or fancy. It’s built around your targets and diet; nutrition comes from real food data.</p>
        <label className="relative mt-4 block">
          <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-silver" />
          <input value={ask} onChange={(e) => setAsk(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && ask.trim() && make()} maxLength={300} placeholder="e.g. creamy chicken pasta" className="field !pl-11" aria-label="What do you want to cook?" />
        </label>
        <div className="-mx-5 mt-3 flex gap-2 overflow-x-auto px-5 pb-0.5 no-scrollbar">
          {ideas.map((i) => (
            <button key={i.label} onClick={() => { setAsk(i.label); void make(i.label); }} disabled={state.busy} className="chip !h-10 shrink-0 !pl-2 text-[14px]">
              <FoodVisual name={i.art} size={28} className="!rounded-full" />{i.label}
            </button>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Recipe filters">
          {FILTERS.map((f) => <button key={f} onClick={() => setFilters((x) => (x.includes(f) ? x.filter((y) => y !== f) : [...x, f]))} className={cx('chip !h-8 !px-3 text-[13px]', filters.includes(f) && 'chip-on')}>{f}</button>)}
        </div>
        <button onClick={() => make()} disabled={state.busy} className="btn-primary mt-4 w-full">
          {state.busy ? <><Loader2 size={18} className="animate-spin" /> Writing your recipe…</> : ask.trim() ? 'Get recipe' : 'Surprise me'}
        </button>
        {state.error && (
          <p className="mt-3 rounded-2xl bg-raised px-3 py-2 text-sm text-silver">
            {state.error} {state.premium && <Link to="/premium" className="font-semibold text-accent">Get Plus</Link>}
          </p>
        )}
        {state.signIn && <div className="mt-3"><SignInButtons /></div>}
      </section>

      {saved.length > 0 && (
        <section>
          <p className="mb-2 px-1 text-[15px] font-semibold">Saved recipes</p>
          <div className="-mx-5 flex gap-2 overflow-x-auto px-5 no-scrollbar">
            {saved.map((r) => (
              <button key={r.id} onClick={() => { haptic(); setRecipe(r.recipe); setSavedId(r.id); }} className={cx('chip shrink-0', savedId === r.id && 'chip-on')}>
                <BookmarkCheck size={15} /> {r.recipe.title}
              </button>
            ))}
          </div>
        </section>
      )}

      {recipe && (
        <RecipeCard
          recipe={recipe}
          savedId={savedId}
          onSave={() => { setSavedId(saveRecipe(recipe)); toast('Recipe saved'); }}
          onDelete={() => { if (savedId) { removeRecipe(savedId); setSavedId(null); toast('Recipe removed'); } }}
        />
      )}
    </div>
  );
}

function RecipeCard({ recipe, savedId, onSave, onDelete }: { recipe: Recipe; savedId: string | null; onSave: () => void; onDelete: () => void }) {
  const nav = useNavigate();
  const { db } = useFoodDb();
  const custom = useStore((s) => s.customFoods);
  const addEntry = useStore((s) => s.addEntry);
  const [logged, setLogged] = useState(false);
  const [asking, setAsking] = useState(false);

  const rows = useMemo(
    () => (db ? recipe.ingredients.map((it) => ({ it, food: confidentMatch([...it.searchQueries, it.localName, it.name].filter(Boolean), { custom }) })) : []),
    [db, recipe, custom],
  );
  // Per serving, from the matched database records.
  const per = useMemo(() => {
    const t = { kcal: 0, protein: 0, carbs: 0, fat: 0, fiber: 0, missing: 0 };
    for (const r of rows) {
      if (!r.food) { t.missing++; continue; }
      const n = nutrientsFor(r.food.per100, r.it.grams / recipe.servings);
      t.kcal += n.kcal ?? 0; t.protein += n.protein; t.carbs += n.carbs ?? 0; t.fat += n.fat ?? 0; t.fiber += n.fiber ?? 0;
    }
    return t;
  }, [rows, recipe.servings]);

  // Which meal is always the person's choice — never guessed from the time.
  function logServing(meal: Meal, date: string) {
    if (tappedTwice(`recipe:${recipe.title}`)) return;
    haptic();
    const plate = { id: crypto.randomUUID(), name: recipe.title };
    for (const r of rows) if (r.food && r.it.grams / recipe.servings >= 1) addEntry({ date, meal, food: r.food, grams: Math.round(r.it.grams / recipe.servings), note: recipe.title, plate });
    setLogged(true);
    setAsking(false);
    toast('1 serving logged');
  }

  return (
    <section className="space-y-3">
      <AllergyTextBanner what="recipe" texts={[recipe.title, ...recipe.ingredients.map((i) => `${i.name} ${i.localName}`)]} />
      <div className="card overflow-hidden">
        <div className="relative bg-accent/[0.07] px-5 pb-5 pt-5">
          <div className="absolute right-4 top-4">
            {savedId ? (
              <button onClick={onDelete} className="grid h-10 w-10 place-items-center rounded-full bg-surface text-silver" style={{ boxShadow: 'var(--shadow)' }} aria-label="Remove saved recipe"><Trash2 size={17} /></button>
            ) : (
              <button onClick={onSave} className="grid h-10 w-10 place-items-center rounded-full bg-surface text-accent" style={{ boxShadow: 'var(--shadow)' }} aria-label="Save recipe"><Bookmark size={17} /></button>
            )}
          </div>
          <span className="block w-20 overflow-hidden rounded-3xl" style={{ boxShadow: 'var(--shadow)' }}>
            <FoodVisual name={`${recipe.title} ${recipe.ingredients[0]?.name ?? ''}`} size={80} />
          </span>
          <p className="mt-4 pr-12 text-[22px] font-extrabold leading-tight tracking-tight">{recipe.title}</p>
          <div className="mt-2.5 flex flex-wrap gap-1.5 text-[13px] font-semibold text-ink/75">
            {recipe.cuisine && <span className="rounded-full bg-surface px-3 py-1">{recipe.cuisine}</span>}
            <span className="flex items-center gap-1 rounded-full bg-surface px-3 py-1"><Clock size={13} /> {recipe.minutes} min</span>
            <span className="flex items-center gap-1 rounded-full bg-surface px-3 py-1"><Users size={13} /> Serves {recipe.servings}</span>
          </div>
        </div>
        <div className="p-5 pt-4">
        <div className="mt-4 grid grid-cols-4 gap-2 text-center">
          {([['kcal', per.kcal, 'Calories'], ['g', per.protein, 'Protein'], ['g', per.carbs, 'Carbs'], ['g', per.fat, 'Fat']] as const).map(([u, v, l]) => (
            <div key={l} className="rounded-2xl bg-raised py-3">
              <p className="num text-[17px] font-extrabold">{fmt(v)}{u === 'g' ? 'g' : ''}</p>
              <p className="text-xs text-silver">{l}</p>
            </div>
          ))}
        </div>
        <p className="mt-2 text-xs text-dim">Per serving · fibre {fmt(per.fiber)} g · calculated from the food database{per.missing ? ` · ${per.missing} ingredient${per.missing > 1 ? 's' : ''} not found, not counted` : ''}</p>
        <MealDateSheet open={asking} onClose={() => setAsking(false)} title="Log 1 serving" cta="Log it" date={todayKey()} onConfirm={logServing} />
        <button onClick={() => setAsking(true)} disabled={logged || !rows.some((r) => r.food)} className="btn-primary mt-4 w-full">
          {logged ? <><Check size={18} /> Logged</> : 'Log 1 serving'}
        </button>
        {rows.some((r) => r.food) && <button onClick={() => nav(handOver(rows.flatMap((r) => (r.food && r.it.grams > 0 ? [{ food: r.food, grams: Math.round((r.it.grams / recipe.servings) * 10) / 10 }] : [])), { name: recipe.title, date: todayKey() }))} className="mt-1 flex h-12 w-full items-center justify-center gap-1.5 text-[14px] font-semibold text-accent" data-testid="recipe-plate">Change it for my serving</button>}
        </div>
      </div>

      <div className="card p-5">
        <p className="text-[17px] font-bold">Ingredients</p>
        <ul className="mt-3 space-y-2.5">
          {rows.map(({ it, food }, i) => (
            <li key={i} className="flex items-center gap-3 text-[15px]">
              <FoodVisual name={it.name} category={food?.category} size={40} />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{it.localName && it.localName !== it.name ? `${it.localName} (${it.name})` : it.name}{it.note && <span className="text-silver">, {it.note}</span>}</p>
                <p className="truncate text-xs text-dim">{food ? `Matched: ${splitName(food.name).title}` : 'Not in our database — not counted'}</p>
              </div>
              <span className="num shrink-0 font-semibold">{fmt(it.grams)} g</span>
            </li>
          ))}
        </ul>
      </div>

      <div className="card p-5">
        <p className="text-[17px] font-bold">Method</p>
        <ol className="mt-3 space-y-3">
          {recipe.steps.map((s, i) => (
            <li key={i} className="flex gap-3 text-[15px] leading-relaxed">
              <span className="num grid h-7 w-7 shrink-0 place-items-center rounded-full bg-raised text-xs font-bold">{i + 1}</span>
              <span>{s}</span>
            </li>
          ))}
        </ol>
        {recipe.tip && <p className="mt-4 flex gap-2 rounded-2xl bg-raised px-4 py-3 text-sm"><Lightbulb size={16} className="mt-0.5 shrink-0 text-accent" /> {recipe.tip}</p>}
      </div>
    </section>
  );
}

/** Recipes you made or imported (with ingredients): open one to log a portion, or add another. */
function MyRecipes() {
  const custom = useStore((s) => s.customFoods);
  const mine = useMemo(() => custom.filter((c) => c.recipe && !c.archived), [custom]);
  return (
    <section>
      <div className="mb-2 flex items-center justify-between px-1">
        <p className="text-[15px] font-semibold">My recipes {mine.length > 0 && <span className="font-normal text-silver">· made or imported</span>}</p>

      </div>
      {mine.length === 0 ? (
        <p className="card p-4 text-sm text-silver">No recipes yet. Add or import one above, then log a portion any time.</p>
      ) : (
        <div className="card divide-y divide-line p-1.5">
          {mine.map((r) => (
            <Link key={r.id} to={`/recipe?id=${r.id}`} className="flex items-center gap-3 px-3 py-2.5">
              <ChefHat size={18} className="shrink-0 text-accent" />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{r.name}</span>
                <span className="block truncate text-xs text-silver">{r.recipe!.ingredients.length} ingredients{r.recipe!.servings ? ` · ${r.recipe!.servings} servings` : ''}{/import|from /i.test(r.sourceNote ?? '') ? ' · imported' : ''}</span>
              </span>
              <ChevronRight size={16} className="shrink-0 text-dim" />
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
