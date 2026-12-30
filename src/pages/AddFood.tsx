import { mealLabel } from '@/lib/meals';
import { CreateFood } from '@/components/CreateFood';
import { sendMessage } from '@/lib/feedback';
import { useCallback, useDeferredValue, useEffect, useMemo, useState } from 'react';
import { AllergyTag, useAvoid } from '@/components/Allergy';
import { foodAllergens } from '@/lib/allergens';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BackButton } from '@/components/BackHeader';
import { Bookmark, BookOpen, Camera, ChevronDown, Globe2, Heart, Layers, Loader2, Mic, Package, Pencil, ScanBarcode, ScanText, Search, Share2, X, Plus } from 'lucide-react';
import { ShareRecipeSheet } from '@/components/ShareRecipe';
import { haptic, tappedTwice, toast } from '@/components/fx';
import { useAllFoods, useFoodDb, useFoodLookup, usePhotoUrl } from '@/lib/hooks';
import { splitName, groupDuplicates, hasCoreNutrition, productName } from '@/lib/foods';
import { searchExternal } from '@/lib/foodSearch';
import { plateParts } from '@/lib/plate';
import { TIER_TITLE, searchInOrder, searchSections, type OrderedRow, type Tier } from '@/lib/searchOrder';
import { deletePhoto } from '@/lib/photos';
import { dietLabel, fitsDiet, plantLevel } from '@/lib/goals';
import { addDays, relativeDay, todayKey } from '@/lib/dates';
import { useStore } from '@/store/useStore';
import type { CustomFood, Food, Meal } from '@/lib/types';
import { FoodSheet } from '@/components/FoodSheet';
import { FoodVisual } from '@/components/FoodIcon';
import { WorldFoods } from '@/components/WorldFoods';
import { VoiceSheet, canUseVoice } from '@/components/VoiceSheet';
import { SavedMealsList } from '@/components/SavedMeals';
import { QuickCalories } from '@/components/QuickCalories';
import { Segmented, Sheet, StateBadge, cx, fmt } from '@/components/ui';
import { CookBook } from '@/components/CookBook';
import { AboutFoodData, FilterBar, NO_FILTERS, applyFilters, applySort, filterCount, type Filters, type SortBy } from '@/components/SearchFilters';

type Sort = 'recent' | 'az' | 'used';

type Tab = 'picks' | 'packaged' | 'recent' | 'favs' | 'saved' | 'myfoods' | 'custom';
const TABS: [Tab, string][] = [['recent', 'Recent'], ['picks', 'Popular'], ['packaged', 'Packaged'], ['favs', 'Favourites'], ['myfoods', 'My foods'], ['custom', 'My recipes'], ['saved', 'Saved meals']];

export default function AddFood() {
  const [quickAdd, setQuickAdd] = useState(false);
  const [creating, setCreating] = useState(() => new URLSearchParams(location.search).get('create') === '1');
  const [choosingRecipe, setChoosingRecipe] = useState(() => new URLSearchParams(location.search).get('recipe') === '1');
  const nav = useNavigate();
  const [params] = useSearchParams();
  const date = params.get('date') ?? todayKey();
  const [voice, setVoice] = useState(() => params.get('voice') === '1');
  const photoId = params.get('photo') ?? undefined;
  const photoUrl = usePhotoUrl(photoId);
  const { db, error } = useFoodDb();
  const all = useAllFoods(); // more dishes arrive just after the app opens: search again then
  const lookup = useFoodLookup();
  const custom = useStore((s) => s.customFoods);
  const recentIds = useStore((s) => s.recentFoodIds);
  const favIds = useStore((s) => s.favoriteFoodIds);
  const diet = useStore((s) => s.profile?.diet);
  const avoid = useAvoid();

  const [q, setQ] = useState(params.get('q') ?? '');
  const dq = useDeferredValue(q);
  // Filters and sort live in one sheet (SearchFilters); the raw/cooked choice also steers the ranking.
  const [filters, setFiltersState] = useState<Filters>(() => { try { return { ...NO_FILTERS, complete: localStorage.getItem('provora-complete-only') === '1' }; } catch { return NO_FILTERS; } });
  const setFilters = (f: Filters) => { setFiltersState(f); try { localStorage.setItem('provora-complete-only', f.complete ? '1' : '0'); } catch { /* ignore */ } };
  const [sortBy, setSortBy] = useState<SortBy>('relevance');
  const [sort, setSort] = useState<Sort>('recent');
  const entries = useStore((s) => s.entries);
  const [tab, setTab] = useState<Tab>((params.get('tab') as Tab | null) ?? (recentIds.length ? 'recent' : 'picks'));
  const [selected, setSelected] = useState<Food | null>(null);
  // Several foods for one meal: stay here after adding, with a Done bar, instead of jumping back each time.
  const [added, setAdded] = useState<{ count: number; meal?: Meal }>({ count: 0 });
  const searching = !!dq.trim();
  const packaged = tab === 'packaged';

  // Start at the top, not where the screen before was scrolled to.
  useEffect(() => { window.scrollTo(0, 0); }, []);

  // A photo handed over from the camera is discarded if nothing gets logged with it.
  useEffect(() => () => {
    if (photoId && !useStore.getState().entries.some((e) => e.photoId === photoId)) void deletePhoto(photoId);
  }, [photoId]);

  // A broad search ("rice") is laid out basic food → varieties → popular dishes → dishes from around the world.
  const saved = useStore((s) => s.savedMeals);
  const savedHits = useMemo(() => { const ws = dq.toLowerCase().split(/\s+/).filter((w) => w.length > 1); return searching && ws.length ? saved.filter((m) => ws.every((w) => m.name.toLowerCase().split(/[^\p{L}\d]+/u).some((x) => x.startsWith(w)))).slice(0, 3) : []; }, [dq, searching, saved]);
  const sections = useMemo(() => (db && searching ? searchSections(dq, { custom }) : null), [db, all, dq, searching, custom]); // eslint-disable-line react-hooks/exhaustive-deps
  // A particular food or dish: foods you've starred or logged before come first among the matches (never a food that doesn't match the words).
  const results = useMemo(() => {
    if (!db || !searching) return [];
    if (sections) return [...new Map(sections.flatMap((x) => x.rows.map((r) => [r.food.id, r.food] as const))).values()];
    // A wider net when filters are on, so filtering never hides foods that were just past the first page.
    const r = searchInOrder(dq, { custom, ...(filterCount(filters) ? { limit: 400 } : {}) });
    const terms = dq.toLowerCase().split(/[^a-z0-9\u00c0-\u024f]+/).filter((t) => t.length > 1);
    const words = (n: string) => n.toLowerCase().split(/[^a-z0-9\u00c0-\u024f]+/);
    const mine = [...new Set([...favIds, ...recentIds])].map((id) => lookup(id)).filter((f): f is Food => !!f && terms.length > 0 && terms.every((t) => words(f.name).some((w) => w.startsWith(t))));
    const ids = new Set(mine.map((f) => f.id));
    // The exact dish stays first; your own versions of it follow.
    const exact = r[0] && r[0].name.toLowerCase() === dq.trim().toLowerCase() && !ids.has(r[0].id) ? [r[0]] : [];
    return [...exact, ...mine, ...r.filter((f) => !ids.has(f.id) && f !== exact[0])];
  }, [db, all, dq, searching, sections, custom, favIds, recentIds, lookup, filters]); // eslint-disable-line react-hooks/exhaustive-deps
  const browse = useMemo(() => {
    const ids = tab === 'recent' ? recentIds : tab === 'favs' ? favIds : [];
    const list =
      tab === 'picks' ? (db?.quickPicks ?? []).filter((f) => fitsDiet(f, diet) && !foodAllergens(f, avoid).length)
      : tab === 'custom' ? sortCustom(custom.filter((c) => !c.archived && c.recipe), sort, entries)
      : tab === 'myfoods' ? sortCustom(custom.filter((c) => !c.archived && !c.recipe), sort, entries)
      : (ids.map(lookup).filter(Boolean) as Food[]);
    return list;
  }, [tab, db, custom, recentIds, favIds, lookup, diet, sort, entries, avoid]);

  // Vegetarian / vegan filter: starts from the person's own diet, can be switched off any time.
  const [plantOnly, setPlantOnly] = useState<'all' | 'vegetarian' | 'vegan'>(() => plantLevel(diet) ?? 'all');
  const base = searching ? applyFilters(results, filters) : browse.filter((f) => !filters.complete || hasCoreNutrition(f));
  // The diet filter never hides foods silently: in a search, show how many matches it hid and let the person see them.
  const hiddenByDiet = plantOnly === 'all' ? [] : base.filter((f) => !fitsDiet(f, plantOnly));
  const [showHidden, setShowHidden] = useState(false);
  useEffect(() => setShowHidden(false), [dq]);
  const afterDiet = plantOnly === 'all' || (searching && showHidden) ? base : base.filter((f) => fitsDiet(f, plantOnly));
  // Allergy guard: search results with anything on the avoid list are left out unless the person asks to see them.
  const hitsAvoid = useCallback((f: Food) => avoid.length > 0 && foodAllergens(f, avoid).length > 0, [avoid]);
  const hiddenByAllergy = useMemo(() => (searching ? afterDiet.filter(hitsAvoid) : []), [searching, afterDiet, hitsAvoid]);
  const [showAllergens, setShowAllergens] = useState(false);
  useEffect(() => setShowAllergens(false), [dq]);
  const list = applySort(searching && !showAllergens && hiddenByAllergy.length ? afterDiet.filter((f) => !hitsAvoid(f)) : afterDiet, searching ? sortBy : 'relevance');
  const groups = useMemo(() => (searching ? groupDuplicates(list) : list.map((food) => ({ food, others: [] as Food[], conflict: false }))), [list, searching]);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  // Opened from the Week Plan: go back to the same day and meal there.
  const fromPlanner = params.get('from') === 'planner';
  const back = () => nav(fromPlanner ? `/coach?${new URLSearchParams({ view: 'plan', sub: 'week', day: date, slot: params.get('meal') ?? '' })}` : date === todayKey() ? '/' : `/?date=${date}`, fromPlanner ? { replace: true } : undefined);
  const snapUrl = `/snap${date !== todayKey() ? `?date=${date}` : ''}`;

  return (
    <div className="animate-fade-up">
      {voice && <VoiceSheet date={date} meal={(params.get('meal') as Meal | null) ?? undefined} plan={params.get('plan') === '1'} onClose={() => setVoice(false)} onSearch={(t) => setQ(t)} />}
      <QuickCalories open={quickAdd} onClose={() => setQuickAdd(false)} date={date} />
      <header className="pt-safe flex items-center justify-between pb-5">
        <BackButton onClick={back} />
        <span className="text-sm font-semibold text-silver">{relativeDay(date)}</span>
      </header>

      {photoUrl ? (
        <div className="relative mb-1 overflow-hidden rounded-3xl" style={{ aspectRatio: '16 / 9' }}>
          <img src={photoUrl} alt="Your meal" className="h-full w-full object-cover" />
          <span className="absolute bottom-3 left-3 rounded-full bg-black/55 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md">Photo attached · pick the food</span>
        </div>
      ) : (
        <h1 className="text-[28px] font-extrabold leading-[1.1] tracking-tight">{fromPlanner ? `Plan ${relativeDay(date)}${params.get('meal') ? `, ${mealLabel(params.get('meal') as Meal).toLowerCase()}` : ''}` : 'What did you eat?'}</h1>
      )}

      <div className="sticky top-0 z-20 -mx-5 mt-4 bg-bg/90 px-5 pb-3 pt-2 backdrop-blur-xl">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search size={19} strokeWidth={2.2} className="absolute left-5 top-1/2 -translate-y-1/2 text-silver" />
            <input
              autoFocus={!!photoId || !!params.get('q')}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search any food or dish"
              className="h-14 w-full rounded-full bg-surface pl-13 pr-12 font-medium outline-none placeholder:text-dim focus:ring-2 focus:ring-ink/70"
              style={{ boxShadow: 'var(--shadow)', paddingLeft: '3.25rem' }}
              enterKeyHint="search"
            />
            {q && (
              <button onClick={() => setQ('')} className="absolute right-3 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full bg-raised" aria-label="Clear search">
                <X size={15} strokeWidth={2.4} />
              </button>
            )}
          </div>
          {canUseVoice && !photoId && (
            <button onClick={() => { haptic(); setVoice(true); }} className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-primary text-on-primary" aria-label="Say what you ate" data-testid="add-voice"><Mic size={21} /></button>
          )}
          {!photoId && (
            <Link to={snapUrl} className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-surface text-ink" style={{ boxShadow: 'var(--shadow)' }} aria-label="Snap a photo">
              <Camera size={22} />
            </Link>
          )}
        </div>
        {searching ? (
          <div className="mt-3 space-y-3">
            <Segmented full value={packaged ? 'packaged' : 'foods'} onChange={(v) => setTab(v === 'packaged' ? 'packaged' : 'picks')} options={[{ value: 'foods', label: 'Foods and dishes' }, { value: 'packaged', label: 'Packaged' }]} />
            {!packaged && <FilterBar pool={results} filters={filters} setFilters={setFilters} diet={plantOnly} setDiet={setPlantOnly} sort={sortBy} setSort={setSortBy} />}
          </div>
        ) : null}
      </div>


      {!searching && !photoId && (
        <div className="mb-5 grid grid-cols-5 gap-1" role="group" aria-label="Other ways to add food" data-testid="food-actions">
          {/* "Enter it" covers creating a food and typing just the numbers (or only the calories). */}
          <Way to={`/barcode${date !== todayKey() ? `?date=${date}` : ''}`} icon={ScanBarcode} label="Barcode" />
          <Way to={`/snap?mode=label${date !== todayKey() ? `&date=${date}` : ''}`} icon={ScanText} label="Food label" testId="scan-label" />
          <Way onClick={() => setChoosingRecipe(true)} icon={BookOpen} label="Recipe" testId="choose-recipe" />
          <Way to={`/meal?date=${date}${params.get('meal') ? `&meal=${params.get('meal')}` : ''}${fromPlanner ? '&from=planner' : ''}`} icon={Layers} label="Build a plate" />
          <Way onClick={() => setCreating(true)} icon={Pencil} label="Enter it" testId="quick-add" />
        </div>
      )}
      {!searching && (
        <div className="-mx-5 mb-4 flex gap-2 overflow-x-auto px-5 no-scrollbar" role="group" aria-label="Your foods">
          {TABS.map(([v, l]) => (
            <button key={v} onClick={() => setTab(v)} aria-pressed={tab === v} className={cx('chip', tab === v && 'chip-on')}>{l}</button>
          ))}
        </div>
      )}

      {!searching && !photoId && tab === 'recent' && <Usuals date={date} onDone={back} />}

      {!searching && packaged && <PackagedPicks date={date} onSearch={(v) => { setQ(v); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />}

      {!searching && !photoId && tab === 'picks' && <WorldFoods onSearch={(v) => { setQ(v); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />}

      {error && <p className="card p-4 text-sm font-medium text-danger">{error}</p>}
      {!db && !error && (
        <p className="flex items-center justify-center gap-2 py-12 font-medium text-silver"><Loader2 className="animate-spin" size={18} /> Loading foods…</p>
      )}

      {!searching && tab === 'saved' && <SavedMealsList date={date} meal={(params.get('meal') as Meal | null) ?? undefined} plan={params.get('plan') === '1'} />}
      {!searching && (tab === 'custom' || tab === 'myfoods') && browse.length > 1 && (
        <div className="mb-3 mt-1 flex gap-2" role="radiogroup" aria-label="Sort">
          {([['recent', 'Newest'], ['az', 'A–Z'], ['used', 'Most used']] as [Sort, string][]).map(([v, l]) => <button key={v} role="radio" aria-checked={sort === v} onClick={() => setSort(v)} className={cx('chip !h-9', sort === v && 'chip-on')}>{l}</button>)}
        </div>
      )}
      {!searching && tab === 'myfoods' && (
        <div className="mb-3 mt-1 flex flex-wrap gap-2" data-testid="library-actions-row">
          <button onClick={() => setCreating(true)} className="chip" data-testid="create-food-card"><Plus size={15} /> Create a food</button>
        </div>
      )}
      {searching && !packaged && plantOnly !== 'all' && (
        <p className="mb-2 px-1 text-[13px] text-silver" data-testid="diet-note">
          {searching && hiddenByDiet.length > 0
            ? showHidden
              ? <>Showing all matches, including {hiddenByDiet.length} that aren’t {plantOnly}. <button onClick={() => setShowHidden(false)} className="font-semibold text-accent">Hide them</button></>
              : <>{hiddenByDiet.length} {hiddenByDiet.length === 1 ? 'match isn’t' : 'matches aren’t'} {plantOnly} (e.g. {splitName(hiddenByDiet[0].name).title}). <button onClick={() => setShowHidden(true)} className="font-semibold text-accent" data-testid="show-hidden">Show {hiddenByDiet.length === 1 ? 'it' : 'them'}</button></>
            : <>Showing {plantOnly} foods only. <Link to="/settings?s=diet" className="font-semibold text-accent">Change your dietary preference in Settings.</Link></>}
        </p>
      )}
      {searching && !packaged && hiddenByAllergy.length > 0 && (
        <p className={cx('mb-2 rounded-2xl px-3.5 py-2.5 text-[13px]', showAllergens ? 'bg-danger/10 text-danger' : 'bg-raised text-silver')} data-testid="allergy-hidden">
          {showAllergens
            ? <>Showing {hiddenByAllergy.length} {hiddenByAllergy.length === 1 ? 'match' : 'matches'} that may contain {[...new Set(hiddenByAllergy.flatMap((f) => foodAllergens(f, avoid)))].join(', ').toLowerCase()}, on your avoid list. <button onClick={() => setShowAllergens(false)} className="font-semibold underline">Hide them</button></>
            : <><b className="text-ink">Allergy guard:</b> {hiddenByAllergy.length} {hiddenByAllergy.length === 1 ? 'match' : 'matches'} may contain {[...new Set(hiddenByAllergy.flatMap((f) => foodAllergens(f, avoid)))].join(', ').toLowerCase()}, on your avoid list, so {hiddenByAllergy.length === 1 ? 'it’s' : 'they’re'} hidden. <button onClick={() => setShowAllergens(true)} className="font-semibold text-accent" data-testid="show-allergens">Show anyway</button></>}
        </p>
      )}
      {!packaged && savedHits.length > 0 && (
        <div className="card mb-3 p-2" data-testid="saved-hits">
          <p className="px-2 pb-1 pt-1.5 text-[13px] font-semibold text-silver">Saved by you</p>
          {savedHits.map((m) => (
            <Link key={m.id} to={`/meal?saved=${m.id}&date=${date}${params.get('meal') ? `&meal=${params.get('meal')}` : ''}${params.get('plan') === '1' ? '&from=planner' : ''}`} className="flex min-h-12 items-center gap-3 rounded-2xl px-2 py-2.5 active:bg-raised">
              <Bookmark size={18} className="shrink-0 text-accent" />
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{m.name}</span><span className="num block truncate text-[13px] text-silver">{Math.round(m.items.reduce((t, i) => t + ((i.food.per100.kcal ?? 0) * i.grams) / 100, 0))} kcal · {m.items.length} food{m.items.length === 1 ? '' : 's'}</span></span>
              <Plus size={18} className="shrink-0 text-accent" />
            </Link>
          ))}
        </div>
      )}
      {db && !packaged && sections && sortBy === 'relevance' && list.length > 0 && <SearchSections key={dq} sections={sections} allowed={list} onPick={setSelected} />}
      {db && !packaged && list.length > 0 && !(tab === 'saved' && !searching) && !(sections && sortBy === 'relevance') && (
        <>
        <div className="card p-2">
          {groups.map((g) => (
            <div key={g.food.id}>
              <FoodRow food={g.food} onClick={() => (!searching && (tab === 'myfoods' || tab === 'custom') && g.food.source === 'custom' ? nav(`/my/${encodeURIComponent(g.food.id)}`) : setSelected(g.food))} />
              {g.others.length > 0 && (
                <button onClick={() => setOpenGroup((o) => (o === g.food.id ? null : g.food.id))} className={cx('mb-1 ml-[86px] mr-3 block text-left text-[13px] font-semibold', g.conflict ? 'text-warn' : 'text-silver')}>
                  {openGroup === g.food.id ? 'Hide' : 'Also in'} {g.others.length} other table{g.others.length > 1 ? 's' : ''}{g.conflict ? ` · calories differ (${Math.round(Math.min(...[g.food, ...g.others].map((x) => x.per100.kcal ?? 0)))}–${Math.round(Math.max(...[g.food, ...g.others].map((x) => x.per100.kcal ?? 0)))} per 100 g) — compare before choosing` : ' · values agree'}
                </button>
              )}
              {openGroup === g.food.id && <div className="ml-6 border-l-2 border-line pl-1">{g.others.map((o) => <FoodRow key={o.id} food={o} onClick={() => setSelected(o)} />)}</div>}
            </div>
          ))}
        </div>
        </>
      )}
      {db && list.length === 0 && !searching && !packaged && tab !== 'saved' && (
        <p className="py-12 text-center text-sm font-medium text-silver">
          {tab === 'recent' ? 'Foods you log show up here.' : tab === 'favs' ? 'Tap the heart on any food to keep it here for quick logging.' : tab === 'custom' ? <>Your created and imported recipes appear here, ready to log. <Link to="/recipes" className="font-semibold text-accent">Explore recipes</Link></> : tab === 'myfoods' ? 'Foods you create appear here. Tap one to log it, or to edit, duplicate or delete it.' : 'Nothing here.'}
        </p>
      )}

      {searching && !packaged && plateParts(dq).length > 1 && (
        <Link to={`/recipe?plate=${encodeURIComponent(dq)}`} className="card mt-4 flex items-center gap-3 p-4 transition active:scale-[.99]">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary"><Plus size={20} /></span>
          <span className="min-w-0 flex-1"><span className="block font-bold">Build this plate</span><span className="block truncate text-sm text-silver">{plateParts(dq).join(' + ')}: each item with its own amount, then the total</span></span>
        </Link>
      )}
      {searching && <WorldProducts key={packaged ? 'packaged' : 'all'} packaged={packaged} query={dq} onPick={setSelected} localCount={results.length} localMatch={closeMatch(dq, results.slice(0, 12).map((r) => r.name))} />}
      {searching && (
        <div className="card mt-6 p-5">
          <p className="text-[17px] font-bold">Can’t find it?</p>
          <p className="mt-1 text-sm text-silver">Describe it, or scan the pack.</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Link to={`/snap?mode=describe&q=${encodeURIComponent(dq)}`} className="btn-primary !h-12 text-sm">Describe it</Link>
            <Link to="/barcode" className="btn-ghost !h-12 text-sm">Scan barcode</Link>
          </div>
          <button onClick={() => setCreating(true)} className="btn-ghost mt-2 w-full !h-12 text-sm">Enter it yourself</button>
          <RequestFood query={dq} />
        </div>
      )}
      <CreateFood open={creating} onClose={() => setCreating(false)} onQuick={() => { setCreating(false); setQuickAdd(true); }} onSaved={() => { setQ(''); setTab('myfoods'); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />

      {db && <AboutFoodData db={db} />}

      {added.count > 0 && !selected && (
        <div className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-lg px-5 pb-[max(env(safe-area-inset-bottom),1rem)]">
          <div className="flex items-center gap-3 rounded-3xl bg-surface p-3 pl-4" style={{ boxShadow: 'var(--shadow)' }}>
            <p className="min-w-0 flex-1 text-[14px] font-semibold">{added.count} food{added.count > 1 ? 's' : ''} added{added.meal ? ` to ${mealLabel(added.meal)}` : ''}</p>
            <button onClick={back} className="btn-primary !h-11 !px-5">Done</button>
          </div>
        </div>
      )}
      <Sheet open={choosingRecipe} onClose={() => setChoosingRecipe(false)} title="Choose recipe">
        {choosingRecipe && <div className="-mt-4"><CookBook logTo={{ date, meal: (params.get('meal') as Meal | null) ?? undefined, plan: params.get('plan') === '1' }} /></div>}
      </Sheet>
      <FoodSheet food={selected} date={date} preset={photoId || params.get('meal') || params.get('plan') ? { ...(photoId ? { photoId } : {}), ...(params.get('meal') ? { meal: params.get('meal') as Meal } : {}), ...(params.get('plan') === '1' ? { plan: true } : {}) } : undefined} onClose={() => setSelected(null)} onSaved={(m) => { setAdded((a) => ({ count: a.count + 1, meal: m ?? a.meal })); setQ(''); }} onSwitchFood={setSelected} />
    </div>
  );
}

/** One of the other ways to add food: an icon with its name underneath, like the shortcuts on Home. */
function Way({ to, onClick, icon: Icon, label, testId }: { to?: string; onClick?: () => void; icon: typeof Plus; label: string; testId?: string }) {
  const body = <><span className="grid h-12 w-12 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }}><Icon size={20} /></span><span className="text-[13px] font-semibold leading-tight">{label}</span></>;
  const cls = 'flex flex-col items-center gap-1.5 text-center transition active:scale-95';
  return to ? <Link to={to} onClick={() => haptic()} className={cls} data-testid={testId}>{body}</Link> : <button type="button" onClick={() => { haptic(); onClick?.(); }} className={cls} data-testid={testId}>{body}</button>;
}

/**
 * Foods beyond the curated database: packaged, supermarket and restaurant products and extra
 * ingredients from USDA FoodData Central and Open Food Facts (through /api/foods: cached, paged,
 * de-duplicated). Runs automatically when local results are thin; "Load more" fetches the next page.
 */
/** Written in letters other than ours: Japanese, Arabic, Russian… One or two of them can be a whole word. */
const otherAlphabet = (q: string) => /[\u0370-\u1dff\u3005-\ud7ff\uf900-\ufaff]/.test(q);
const tooShort = (q: string) => q.trim().length < (otherAlphabet(q) ? 2 : 3);
/** True when some local food's name contains every word typed (so the dish is really in the app, not just a near-spelling). */
export function closeMatch(query: string, names: string[]): boolean {
  const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]+/g, ' ');
  const words = norm(query).split(/\s+/).filter((w) => w.length > 2 && !['and', 'with', 'the'].includes(w));
  // A name in another alphabet (寿司, молоко) is only in the online database.
  if (!words.length) return !otherAlphabet(query);
  return names.some((n) => { const t = norm(n); return words.every((w) => t.includes(w.replace(/s$/, ''))); });
}

export function WorldProducts({ query, onPick, localCount, localMatch, packaged = false }: { /** Packaged products only, searched straight away. */ packaged?: boolean; query: string; onPick: (f: Food) => void; localCount: number; localMatch: boolean }) {
  const [requested, setRequested] = useState(false);
  const [retry, setRetry] = useState(0);
  const [state, setState] = useState<{ q: string; foods: Food[]; page: number; hasMore: boolean; error?: boolean; loading: boolean } | null>(null);
  // Search online by itself when the app has few results, or none that really match what was typed.
  const auto = packaged || localCount < 6 || !localMatch;
  const [online, setOnline] = useState(() => typeof navigator === 'undefined' || navigator.onLine);
  useEffect(() => { const up = () => setOnline(true), down = () => setOnline(false); addEventListener('online', up); addEventListener('offline', down); return () => { removeEventListener('online', up); removeEventListener('offline', down); }; }, []);
  const active = requested || auto;

  useEffect(() => setRequested(false), [query]);
  useEffect(() => {
    if (!active || tooShort(query)) return;
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      setState({ q: query, foods: [], page: 1, hasMore: false, loading: true });
      searchExternal(query, 1, ctrl.signal, packaged)
        .then((r) => setState({ q: query, foods: r.foods, page: 1, hasMore: r.hasMore, loading: false }))
        .catch((e: Error) => { if (e.name === 'AbortError') return; console.warn('online food search failed', e); setState({ q: query, foods: [], page: 1, hasMore: false, loading: false, error: true }); });
    }, 650);
    return () => { clearTimeout(t); ctrl.abort(); };
  }, [query, active, retry, packaged]);

  async function more() {
    if (!state || state.loading) return;
    const next = state.page + 1;
    setState({ ...state, loading: true });
    try {
      const r = await searchExternal(state.q, next, undefined, packaged);
      const have = new Set(state.foods.map((f) => f.id));
      setState({ ...state, foods: [...state.foods, ...r.foods.filter((f) => !have.has(f.id))], page: next, hasMore: r.hasMore, loading: false });
    } catch {
      setState({ ...state, loading: false, hasMore: false });
    }
  }

  if (tooShort(query)) return null;
  if (!online)
    return <p className="mt-4 rounded-2xl bg-raised px-4 py-3 text-sm text-silver" data-testid="offline-note"><Globe2 size={14} className="mr-1.5 inline" />You’re offline. Connect to the internet to search millions more dishes, products and restaurant foods online.</p>;
  if (!active)
    return (
      <div className="mt-3" data-testid="search-more">
        <button onClick={() => setRequested(true)} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-surface text-sm font-semibold" style={{ boxShadow: 'var(--shadow)' }}>
          <Search size={16} /> Search for more foods
        </button>
      </div>
    );

  const first = !state || (state.loading && !state.foods.length);
  return (
    <section className="mt-6" data-testid="world-results">
      <p className="mb-2 flex items-center gap-1.5 px-1 text-sm font-semibold text-silver">{packaged ? <Package size={15} /> : <Globe2 size={15} />} {packaged ? 'Packaged foods' : 'More from online: dishes, products, brands and restaurants'}</p>
      {first ? (
        <p className="flex items-center gap-2 px-1 py-4 text-sm text-silver"><Loader2 size={15} className="animate-spin" /> {packaged ? 'Searching packaged foods…' : 'Searching USDA and Open Food Facts…'}</p>
      ) : state.error ? (
        <p className="px-1 py-3 text-sm text-silver">More foods aren’t available right now. <button onClick={() => setRetry((n) => n + 1)} className="font-semibold text-accent">Try again</button></p>
      ) : state.foods.length === 0 ? (
        <p className="px-1 py-3 text-sm text-silver">{packaged ? 'No packaged food found. Try the brand name, or scan the barcode.' : 'Nothing found online either. Try another spelling, or create it below.'}</p>
      ) : (
        <>
          <div className="card p-2">{state.foods.map((f) => <FoodRow key={f.id} food={f} onClick={() => onPick(f)} />)}</div>
          {state.hasMore && (
            <button onClick={more} disabled={state.loading} className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-surface text-sm font-semibold" style={{ boxShadow: 'var(--shadow)' }}>
              {state.loading ? <Loader2 size={15} className="animate-spin" /> : null} Load more
            </button>
          )}
          <p className="mt-2 px-1 text-[13px] text-dim">Products from <a className="underline" href="https://fdc.nal.usda.gov/" target="_blank" rel="noreferrer">USDA</a> and <a className="underline" href="https://world.openfoodfacts.org/" target="_blank" rel="noreferrer">Open Food Facts</a> (ODbL). Check the values match your pack.</p>
        </>
      )}
    </section>
  );
}

/** Packaged foods before anything is typed: scan the pack, or start from a kind of product. */
const PACKS: [string, string][] = [['Cereal', 'cereal'], ['Crisps and chips', 'potato chips'], ['Chocolate', 'chocolate'], ['Yogurt', 'yogurt'], ['Bread', 'bread'], ['Instant noodles', 'instant noodles'], ['Biscuits and cookies', 'cookies'], ['Protein bars', 'protein bar'], ['Soft drinks', 'soda'], ['Juice', 'juice'], ['Frozen pizza', 'frozen pizza'], ['Ice cream', 'ice cream'], ['Soup', 'soup'], ['Sauces', 'sauce'], ['Cheese', 'cheese'], ['Plant milk', 'oat milk']];
function PackagedPicks({ date, onSearch }: { date: string; onSearch: (q: string) => void }) {
  return (
    <section data-testid="packaged-picks">
      <Link to={`/barcode${date !== todayKey() ? `?date=${date}` : ''}`} onClick={() => haptic()} className="card flex items-center gap-4 p-4 transition active:scale-[.99]">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-primary text-on-primary"><ScanBarcode size={22} /></span>
        <span className="min-w-0 flex-1"><span className="block text-[17px] font-bold">Scan the barcode</span><span className="block text-sm text-silver">Or type a brand or product above</span></span>
      </Link>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        {PACKS.map(([label, q]) => <button key={q} onClick={() => { haptic(); onSearch(q); }} className="card min-h-12 px-4 py-3.5 text-left text-[15px] font-semibold transition active:scale-[.98]">{label}</button>)}
      </div>
    </section>
  );
}

/** How many of each kind show before "Show all". */
const FIRST: Record<Tier, number> = { basic: 3, varieties: 8, dishes: 6, world: 10, more: 0 };

/**
 * Results for a broad search under four headings, always in the same order. Long lists open on request;
 * the other database entries (raw and cooked figures, other plates of the same dish) are last.
 */
function SearchSections({ sections, allowed, onPick }: { sections: { tier: Tier; rows: OrderedRow[] }[]; /** What the diet, allergy and other filters left. */ allowed: Food[]; onPick: (f: Food) => void }) {
  const [shown, setShown] = useState<Partial<Record<Tier, number>>>({});
  const ok = useMemo(() => new Set(allowed.map((f) => f.id)), [allowed]);
  return (
    <div className="space-y-4" data-testid="search-sections">
      {sections.map(({ tier, rows }) => {
        const mine = rows.filter((r) => ok.has(r.food.id));
        if (!mine.length) return null;
        const n = shown[tier] ?? FIRST[tier];
        const left = mine.length - n;
        return (
          <section key={tier} data-testid={`tier-${tier}`}>
            <h2 className="mb-1.5 px-1 text-[15px] font-bold">{TIER_TITLE[tier]}</h2>
            {n > 0 && <div className="card p-2">{mine.slice(0, n).map((r) => <FoodRow key={`${r.food.id}${r.label ?? ''}`} food={r.food} label={r.label} sub={r.near ?? r.country} onClick={() => onPick(r.food)} />)}</div>}
            {left > 0 && (
              <button onClick={() => setShown((x) => ({ ...x, [tier]: n + (n ? 30 : 20) }))} className="mt-1 flex h-11 w-full items-center justify-center gap-1.5 text-[14px] font-semibold text-accent" data-testid={`more-${tier}`}>
                {tier === 'more' && !n ? `Show ${left} more detailed entries` : `Show more (${left})`} <ChevronDown size={16} />
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}

/** A normal serving to show and quick-log: "1 medium", "1 cup", "1 serving" — not "1 linear inch" or a pinch. */
function typicalPortion(food: Food): { label: string; grams: number } {
  const ok = (food.portions ?? []).filter((p) => p.grams >= 25 && p.grams <= 500 && !/inch|tbsp|tsp|tablespoon|teaspoon|\boz\b|fl oz|nlea|pat\b|\bdash|pinch/i.test(p.label));
  const score = (l: string) => (/medium|serving|regular|whole|piece|\bportion|bowl|plate/i.test(l) ? 0 : /cup|large|small|slice|1 \w+$/i.test(l) ? 1 : 2);
  return ok.sort((a, b) => score(a.label) - score(b.label))[0] ?? { label: '100 g', grams: 100 };
}

function FoodRow({ food, onClick, label, sub }: { food: Food; onClick: () => void; /** The everyday name, when the record's own is a table entry ("Rice, white, basmati, boiled…"). */ label?: string; /** Where a dish is from, or that the closest record is used. */ sub?: string }) {
  const named = food.source === 'off' || food.source === 'usda-branded' ? { title: productName(food), detail: '' } : splitName(food.name);
  const title = label ?? named.title, detail = [sub && `${sub.charAt(0).toUpperCase()}${sub.slice(1)}`, label ? splitName(food.name).title.toLowerCase() === label.toLowerCase() ? named.detail : [named.title, named.detail].filter(Boolean).join(', ') : named.detail].filter(Boolean).join(' · ');
  const isFav = useStore((s) => s.favoriteFoodIds.includes(food.id));
  const toggleFavorite = useStore((s) => s.toggleFavorite);
  const rememberFood = useStore((s) => s.rememberFood);
  const [share, setShare] = useState(false);
  // Calories for a normal serving ("105 kcal, 1 medium"), like a food diary shows them; 100 g when there is none.
  const portion = typicalPortion(food);
  const kcal = food.per100.kcal != null ? (food.per100.kcal * portion.grams) / 100 : null;
  const protein = (food.per100.protein * portion.grams) / 100;
  return (
    <div className="flex items-center rounded-3xl transition active:bg-raised/60">
    <button onClick={onClick} className="flex min-w-0 flex-1 items-center gap-3 p-2.5 pr-1 text-left transition active:scale-[.99]">
      <FoodVisual name={food.name} category={food.category} fdcId={food.fdcId} size={54} />
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 text-[15px] font-bold leading-snug">{title}</p>
        {detail && <p className="truncate text-[13px] text-silver">{detail}</p>}
        <p className="num text-[14px] font-semibold">{kcal != null ? `${fmt(kcal)} kcal` : '– kcal'} · <span className="text-accent">{fmt(protein, protein < 10 ? 1 : 0)} g protein</span></p>
        <p className="num truncate text-[13px] text-silver">{portion.label}{portion.label.includes(' g') ? '' : ` (${fmt(portion.grams)} g)`}</p>
        {/* Labels wrap onto a second line rather than spill into the buttons. */}
        <div className="mt-1 flex min-w-0 flex-wrap items-center gap-1.5 empty:hidden">
          {(() => { const l = dietLabel(food); return l ? <span className="rounded-full bg-accent/10 px-2 py-0.5 text-[12px] font-semibold text-accent">{l}</span> : null; })()}
          <StateBadge state={food.state} className="shrink-0" />
          <AllergyTag food={food} />
          {/* No country or database tags on ordinary cards: only what kind of food it is when that matters. */}
          {food.source === 'recipe' && <span className="shrink-0 rounded-full bg-raised px-2 text-[13px] font-semibold leading-5 text-silver">Recipe</span>}
        </div>
      </div>
    </button>
      {'recipe' in food && (food as CustomFood).recipe && (
        <>
          <button onClick={() => setShare(true)} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-raised text-accent" aria-label={`Share ${title}`}><Share2 size={16} /></button>
          <Link to={`/recipe?id=${encodeURIComponent(food.id)}`} className="ml-1 grid h-10 shrink-0 place-items-center rounded-full bg-raised px-3 text-xs font-bold text-accent">Edit</Link>
          <ShareRecipeSheet food={food as CustomFood} open={share} onClose={() => setShare(false)} />
        </>
      )}
    {/* Favourites are added on the food's own screen; a saved one shows its heart here and can be taken off. */}
    {isFav && (<button
      onClick={() => { haptic(); rememberFood(food); toggleFavorite(food.id); toast(isFav ? 'Removed from favourites' : 'Saved to favourites'); }}
      className={cx('grid h-11 w-9 shrink-0 place-items-center rounded-full transition active:scale-90', isFav ? 'text-accent' : 'text-dim')}
      aria-label={isFav ? 'Remove from favourites' : 'Save to favourites'}
      aria-pressed={isFav}
    >
      <Heart size={18} fill={isFav ? 'currentColor' : 'none'} />
    </button>)}
    {/* + opens the portion editor (amount, unit, meal) — it never logs straight away. */}
    <button onClick={() => { haptic(); rememberFood(food); onClick(); }} className="mr-1.5 grid h-11 w-11 shrink-0 place-items-center rounded-full bg-raised text-accent transition active:scale-90" aria-label={`Choose a portion of ${title}`} data-testid="food-plus">
      <Plus size={22} strokeWidth={2.5} />
    </button>
    </div>
  );
}


/**
 * Meal memory: what this person usually eats at this time of day (from the last 30 days),
 * with their usual amount. One tap logs it; they can still change the weight afterwards.
 */
function Usuals({ date, onDone }: { date: string; onDone: () => void }) {
  const entries = useStore((s) => s.entries);
  const addEntry = useStore((s) => s.addEntry);
  const usual = useMemo(() => {
    const from = addDays(todayKey(), -30);
    const by = new Map<string, { e: (typeof entries)[number]; grams: number[] }>();
    for (const e of entries) {
      if (e.date <= from || e.planned) continue;
      const cur = by.get(e.foodId) ?? { e, grams: [] };
      cur.grams.push(e.grams);
      by.set(e.foodId, cur);
    }
    const today = new Set(entries.filter((e) => e.date === date).map((e) => e.foodId));
    return [...by.values()]
      .filter((x) => x.grams.length >= 2 && !today.has(x.e.foodId))
      .sort((a, b) => b.grams.length - a.grams.length)
      .slice(0, 4)
      .map((x) => ({ e: x.e, times: x.grams.length, grams: [...x.grams].sort((a, b) => a - b)[Math.floor(x.grams.length / 2)] }));
  }, [entries, date]);
  if (!usual.length) return null;
  const log = (u: (typeof usual)[number]) => {
    if (tappedTwice(`usual:${u.e.foodId}`)) return;
    haptic();
    // Logged to the meal they usually have it at (shown on the row), not one guessed from the clock.
    const added = addEntry({ date, meal: u.e.meal, food: { ...u.e.food, id: u.e.foodId, category: '', portions: [] } as Food, grams: u.grams });
    toast(`Logged ${splitName(u.e.food.name).title.split(',')[0]} · ${fmt(u.grams)} g`, { action: { label: 'Undo', run: () => useStore.getState().removeEntry(added.id) } });
  };
  return (
    <section className="mb-5">
      <div className="mb-2 flex items-center justify-between px-1">
        <p className="text-[15px] font-semibold">Your usuals</p>
        {usual.length > 1 && <button onClick={() => { usual.forEach(log); onDone(); }} className="text-sm font-semibold text-accent">Log all</button>}
      </div>
      <div className="card p-1.5">
        {usual.map((u) => (
          <button key={u.e.foodId} onClick={() => log(u)} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition active:bg-raised">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent/10 text-accent"><Plus size={17} /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold">{splitName(u.e.food.name).title.split(',')[0]}</span>
              <span className="num block text-xs text-silver">{fmt(u.grams)} g · {u.e.food.per100.kcal != null ? `${fmt((u.e.food.per100.kcal * u.grams) / 100)} kcal · ` : ''}logged {u.times}× this month · {mealLabel(u.e.meal)}</span>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** Ask the team to add a food that isn't in the database. */
function RequestFood({ query }: { query: string }) {
  const [sent, setSent] = useState<string | null>(null);
  if (!query.trim()) return null;
  if (sent === query) return <p className="mt-3 text-center text-[13px] font-semibold text-accent">Thanks — we’ll look at adding “{query}”.</p>;
  return (
    <button
      onClick={async () => { try { await sendMessage('food-request', query.trim()); setSent(query); haptic(); } catch (e) { toast((e as Error).message); } }}
      className="mt-3 w-full text-center text-[14px] font-semibold text-silver underline"
    >
      Request “{query.trim().slice(0, 40)}” to be added
    </button>
  );
}

/** My recipes and foods: newest first, A–Z, or the ones you log most. */
function sortCustom<T extends { id: string; name: string; createdAt?: number; updatedAt?: number }>(list: T[], sort: Sort, entries: { foodId: string }[]): T[] {
  if (sort === 'az') return [...list].sort((a, b) => a.name.localeCompare(b.name));
  if (sort === 'used') {
    const n = new Map<string, number>();
    for (const e of entries) n.set(e.foodId, (n.get(e.foodId) ?? 0) + 1);
    return [...list].sort((a, b) => (n.get(b.id) ?? 0) - (n.get(a.id) ?? 0) || a.name.localeCompare(b.name));
  }
  return [...list].sort((a, b) => (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0));
}
