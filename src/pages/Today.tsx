import { energy, energyNum, energyUnit } from '@/lib/show';
import { WellnessCard } from '@/components/Wellness';
import { PhotoDiary } from '@/components/PhotoDiary';
import { WaterCard, waterGoal } from '@/components/Water';
import { SwipeAway } from '@/components/Swipe';
import { Logo } from '@/components/Logo';
import { useMemo, useRef, useState } from 'react';
import { CopyEditSheet } from '@/components/CopyPicker';
import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, Check, Copy, Droplet, Drumstick, Flame, Gem, GlassWater, Leaf, Plus, Search as SearchIcon, SlidersHorizontal, Wheat } from 'lucide-react';
import { useStore, goalOn } from '@/store/useStore';
import { useDay, useFoodLookup } from '@/lib/hooks';
import { freshPlates } from '@/lib/plates';
import { addDays, fromKey, relativeDay, todayKey, weekOf } from '@/lib/dates';
import { missingAll, sumEntries, type Totals } from '@/lib/nutrition';
import { adjustTargets } from '@/lib/dayTargets';
import { dailyTargets, type Targets } from '@/lib/energy';
import type { Food, LogEntry } from '@/lib/types';
import { SleepCard } from '@/components/Sleep';
import { MovementCard } from '@/components/Movement';
import { DEFAULT_HOME, GROUP_TITLE, keysIn } from '@/components/Nutrients';
import { FastingCard } from '@/components/Fasting';
import type { HomeNutrient } from '@/lib/types';
import { Pill, Ring, Sheet, cx, fmt } from '@/components/ui';
import { ColourDots } from '@/components/ColourDots';
import { BrandName, CountUp, haptic, tappedTwice, toast } from '@/components/fx';
import { ALL_KEYS, isDetail, NOT_MEASURED, NUTRIENTS } from '@/lib/nutrients';
import { useDetails } from '@/lib/nutrientDetails';
import { reference } from '@/lib/references';
import { loggingStreak } from '@/lib/streak';
import { PlanCheckSheet, PlanDueCard } from '@/components/PlanCheck';
import { Suggestions } from '@/components/Suggestions';
import { LogBar, Shortcuts } from '@/components/QuickActions';
import { HomeSections } from '@/components/HomeSections';
import { homeShows, type HomeSection } from '@/lib/homeSections';
import { FoodSheet } from '@/components/FoodSheet';
import { NotificationBell } from '@/components/Notifications';
import { SaveMealButton } from '@/components/SavedMeals';
import { ExerciseList } from '@/components/LogMenu';


export function entryAsFood(e: LogEntry, lookup: (id: string) => Food | undefined): Food {
  const live = lookup(e.foodId);
  return {
    id: e.foodId,
    fdcId: e.food.fdcId,
    ref: e.food.ref,
    name: e.food.name,
    state: e.food.state,
    per100: e.food.per100,
    source: e.food.source,
    sourceNote: e.food.sourceNote,
    category: live?.category ?? '',
    portions: live?.portions ?? [],
  };
}

export default function Today() {
  const [params, setParams] = useSearchParams();
  const today = todayKey();
  const date = params.get('date') ?? today;
  const setDate = (d: string) => setParams(d === today ? {} : { date: d }, { replace: true });
  const { entries, totals, goal } = useDay(date);
  const profile = useStore((s) => s.profile);
  const profileWeight = profile?.bodyWeightKg;
  const burned = useStore((s) => s.exercises.filter((e) => e.date === date).reduce((a, e) => a + e.kcal, 0));
  const settings = useStore((s) => s.settings);
  const addBurned = settings.addBurned ?? false;
  const targets = useMemo(() => adjustTargets(profile ? dailyTargets(profile, goal) : null, settings, date, burned), [profile, goal, settings, date, burned]);
  const lookup = useFoodLookup();
  const [editing, setEditing] = useState<LogEntry | null>(null);
  const [checking, setChecking] = useState<LogEntry | null>(null);
  // Fasting shows on Home only while a fast is running (start one from the + menu, search or Progress).
  const ramadanOn = useStore((s) => !!s.settings.ramadan?.on);
  const fastRunning = useStore((s) => (s.fasts ?? []).some((f) => !f.end));
  const { streak } = useGoalStats(date);
  void streak;
  const allEntries = useStore((s) => s.entries);
  const logStreak = useMemo(() => loggingStreak(allEntries, todayKey()).current, [allEntries]);
  const gentle = useStore((s) => !!s.settings.gentle);
  const simple = useStore((s) => s.settings.tracking === 'simple');
  const photoDiary = useStore((s) => s.settings.tracking === 'photo');
  const shows = (id: HomeSection) => homeShows(settings, id);
  const [arranging, setArranging] = useState(false);
  // The bell's "Water check" still opens the water log when Water is hidden.
  const [waterAsked] = useState(params.get('water') === '1');
  const water = shows('water') || waterAsked || params.get('water') === '1';

  const isToday = date === today;

  return (
    <div className="animate-fade-up">
      <header className="pt-safe pb-4">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2">
            <Logo size={30} />
            <BrandName className="text-[22px]" />
          </span>
          <span className="flex items-center gap-2">
            {!gentle && (
              <Link to="/streak" aria-label={`${logStreak}-day logging streak`} data-testid="streak-icon" className="transition active:scale-95">
                <Pill>
                  <Flame size={15} className="text-accent" fill="currentColor" fillOpacity={0.2} />
                  <span className="num">{logStreak}</span>
                </Pill>
              </Link>
            )}
            <NotificationBell />
          </span>
        </div>
        <Greeting name={profile?.name} date={date} />
      </header>

      {(goal > 400 || (profileWeight ?? 0) > 300) && (
        <Link to="/settings?s=you&edit=1" className="mb-4 flex items-center gap-3 rounded-3xl bg-danger/10 p-4 text-danger">
          <span className="flex-1 text-sm font-medium">Your daily target ({fmt(goal)} g) looks too high — your body weight may be mistyped. Tap to fix it.</span>
          <span className="rounded-full bg-danger px-3 py-1.5 text-xs font-semibold text-white">Fix</span>
        </Link>
      )}

      <WeekStrip date={date} onSelect={setDate} />
      {!isToday && (
        <div className="mt-4 flex items-center gap-3 rounded-3xl bg-accent/10 px-4 py-3">
          <span className="min-w-0 flex-1 text-[15px] font-semibold text-accent">{date > today ? 'Planning' : 'Viewing'} {fromKey(date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <Link to={`/add?date=${date}`} className="shrink-0 rounded-full bg-accent px-3.5 py-1.5 text-sm font-bold text-white">{date > today ? '+ Plan food' : '+ Add food'}</Link>
          <button onClick={() => setDate(today)} className="shrink-0 text-sm font-semibold text-accent">Today</button>
        </div>
      )}
      {date <= today && <div className="mt-4"><LogBar dateQuery={isToday ? '' : `?date=${date}`} /></div>}
      {/* Calories come straight after logging, so they show without scrolling. */}
      {!photoDiary && <HeroCard totals={totals} goal={goal} targets={targets} burned={burned} addBurned={addBurned} />}
      {date <= today && shows('shortcuts') && <div className="mt-3"><Shortcuts /></div>}
      {isToday && shows('library') && <WellnessCard />}
      {isToday && <SwipeAway id="restored"><Restored /></SwipeAway>}
      {isToday && <SwipeAway id={`welcome-${date}`}><WelcomeBack /></SwipeAway>}

      <div className="">
      <div>
      {photoDiary ? <PhotoDiary entries={entries} date={date} /> : shows('nutrition') && (
        <>
          <MacroCards totals={totals} goal={goal} targets={targets} simple={simple} date={date} />
        </>
      )}
      </div>

      <section className="mt-6">
        {/* "Recently eaten" list removed from Home: today's food is in the Diary. */}
        {entries.length > 0 && (
          <div className="mb-3 flex items-center justify-between px-1" data-testid="home-diary-row">
            <span className="text-[15px] text-silver">{entries.length} food{entries.length === 1 ? '' : 's'} logged{isToday ? ' today' : ` · ${relativeDay(date)}`}</span>
            <span className="flex items-center gap-4"><SaveMealButton entries={entries} /><Link to={`/history?date=${date}`} className="hit text-sm font-semibold text-accent">Diary</Link></span>
          </div>
        )}
        {isToday && <SwipeAway id={`plan-due-${date}`} className="mb-3"><PlanDueCard /></SwipeAway>}
        {entries.length === 0 && (
          <>
          <SwipeAway id={`empty-${date}`} close>
            <Link to={`/add${!isToday ? `?date=${date}` : ''}`} draggable={false} className="card flex items-center gap-4 p-4 pr-11 transition active:scale-[.99]" data-testid="empty-card">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-primary text-on-primary"><Plus size={24} strokeWidth={2.6} /></span>
              <span>
                <span className="block font-semibold">You haven’t logged anything yet</span>
                <span className="block text-sm font-medium text-silver">Say it, search for it or scan it.</span>
              </span>
            </Link>
          </SwipeAway>
          {isToday && <SwipeAway id={`copy-yesterday-${date}`}><CopyYesterday /></SwipeAway>}
          </>
        )}
      </section>
      </div>

      {shows('exercise') && <ExerciseList date={date} />}
      {isToday && shows('suggestions') && <SwipeAway id={`suggestions-${date}`} className="mt-2"><Suggestions remaining={Math.max(0, goal - totals.protein)} /></SwipeAway>}
      {/* Water and sleep together: water first. */}
      {(water || shows('sleep')) && <div className="card mt-4 overflow-hidden" data-testid="water-sleep">{water && <WaterCard date={date} bare />}{shows('sleep') && <SleepCard date={date} bare first={!water} />}</div>}
      {shows('movement') && <MovementCard date={date} />}
      {isToday && (fastRunning || ramadanOn) && <FastingCard />}

      <button onClick={() => { haptic(); setArranging(true); }} className="mx-auto mt-6 flex h-11 items-center gap-2 px-4 text-[14px] font-semibold text-silver" data-testid="edit-home"><SlidersHorizontal size={16} /> Choose what shows here</button>
      <Sheet open={arranging} onClose={() => setArranging(false)} title="What shows on Home"><HomeSections /></Sheet>
      <PlanCheckSheet entry={checking} onClose={() => setChecking(null)} />
      <FoodSheet food={editing ? entryAsFood(editing, lookup) : null} entry={editing ?? undefined} date={date} onClose={() => setEditing(null)} />
    </div>
  );
}

/** The day's calories as one ring: white for what's eaten, amber when over. Without a goal the track is dotted. */
function Gauge({ pct, over, hasGoal, children }: { pct: number; over: boolean; hasGoal: boolean; children: React.ReactNode }) {
  const S = 128, W = 10, R = (S - W) / 2, C = 2 * Math.PI * R;
  return (
    <div className="relative shrink-0" style={{ width: S, height: S }}>
      <svg width={S} height={S} className="-rotate-90" aria-hidden>
        <circle cx={S / 2} cy={S / 2} r={R} fill="none" stroke="rgb(255 255 255 / 0.2)" strokeWidth={W} strokeLinecap="round" strokeDasharray={hasGoal ? undefined : '0.1 16'} />
        {hasGoal && pct > 0 && <circle cx={S / 2} cy={S / 2} r={R} fill="none" stroke={over ? 'rgb(255 210 110)' : '#fff'} strokeWidth={W} strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - pct)} style={{ transition: 'stroke-dashoffset .6s ease' }} />}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">{children}</div>
    </div>
  );
}

function HeroCard({ totals, goal, targets, burned = 0, addBurned }: { totals: Totals; goal: number; targets: Targets | null; burned?: number; addBurned?: boolean }) {
  // Show what's left (default) or what's been eaten; remembered.
  const view = useStore((s) => s.settings.dashView) ?? 'left';
  const updateSettings = useStore((s) => s.updateSettings);
  // Calories are always shown.
  const showLeft = !!targets && view === 'left';
  const kcalLeft = targets ? targets.kcal - totals.kcal : 0;
  const kcalPct = targets ? totals.kcal / targets.kcal : 0;
  const over = !!targets && kcalLeft < 0;
  const unitWord = energyUnit();

  // Nutivili AI's signature: an evergreen "fuel gauge" for the day.
  const pct = Math.max(0, Math.min(1, kcalPct));
  return (
    <section className="mt-3 rounded-3xl p-4 text-white" data-testid="hero" style={{ background: 'linear-gradient(150deg, rgb(var(--hero-a)), rgb(var(--hero-b)) 55%, rgb(var(--hero-c)))' }}>
      <div className="flex items-center gap-4">
        <Gauge pct={pct} over={over} hasGoal={!!targets}>
          <CountUp value={Math.round(energyNum(showLeft ? Math.abs(kcalLeft) : totals.kcal))} className={cx('num font-extrabold leading-none', Math.abs(kcalLeft) >= 10000 ? 'text-[22px]' : 'text-[28px]')} />
          <p className="mt-0.5 text-[13px] font-medium">{showLeft ? (over ? `${unitWord} over` : `${unitWord} left`) : `${unitWord} eaten`}</p>
        </Gauge>
        <div className="min-w-0 flex-1">
          {targets ? (
            <>
              <div className="grid grid-cols-2 rounded-xl bg-black/15 p-0.5" role="group" aria-label="Show calories">
                {(['left', 'eaten'] as const).map((v) => (
                  <button key={v} onClick={() => updateSettings({ dashView: v })} aria-pressed={view === v} className={cx('hit h-8 rounded-[10px] text-[13px] font-semibold transition', view === v ? 'bg-white text-[rgb(var(--hero-c))]' : 'text-white')}>{v === 'eaten' ? 'Eaten' : 'Left'}</button>
                ))}
              </div>
              <dl className="mt-2.5 space-y-1 text-[14px]">
                {([showLeft ? ['Eaten', `${fmt(energyNum(totals.kcal))}${totals.incomplete.kcal ? '*' : ''}`] : [over ? 'Over' : 'Left', fmt(energyNum(Math.abs(kcalLeft)))], ['Goal', fmt(energyNum(targets.kcal))], ['Burned', burned > 0 ? `${addBurned ? '+' : ''}${fmt(burned)}` : '0']] as const).map(([k, v]) => (
                  <div key={k} className="flex items-baseline justify-between gap-2"><dt>{k}</dt><dd className="num text-[15px] font-bold">{v}</dd></div>
                ))}
              </dl>
            </>
          ) : (
            <Link to="/settings?s=you&edit=1" className="block text-sm font-semibold underline">Add height & age for a calorie goal</Link>
          )}
        </div>
      </div>
      {totals.incomplete.kcal && (
        <p className="mt-3 text-[13px] leading-snug">* Some food you logged has no calorie value in its source data, so this total may be low. Tap the food to check or add values.</p>
      )}
      {totals.protein >= goal && goal > 0 && (
        <p className="mt-3 flex items-center justify-center gap-1.5 text-[13px] font-semibold"><Check size={14} strokeWidth={3} /> Protein goal hit</p>
      )}
    </section>
  );
}

function WeekStrip({ date, onSelect }: { date: string; onSelect: (d: string) => void }) {
  const entries = useStore((s) => s.entries);
  const goalHistory = useStore((s) => s.goalHistory);
  const profile = useStore((s) => s.profile);
  const days = weekOf(date);
  const today = todayKey();
  const touch = useRef<number | null>(null);

  const go = (dir: 1 | -1) => {
    // Up to four weeks ahead, for planning meals.
    const next = addDays(date, dir * 7);
    const limit = addDays(today, 28);
    onSelect(next > limit ? limit : next);
  };

  return (
    <div
      className="grid grid-cols-7 gap-1 select-none"
      onTouchStart={(e) => (touch.current = e.touches[0].clientX)}
      onTouchEnd={(e) => {
        if (touch.current == null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1);
        touch.current = null;
      }}
    >
      {days.map((d) => {
        const p = sumEntries(entries.filter((e) => e.date === d)).protein;
        const g = goalOn(d, goalHistory, profile);
        const v = g ? p / g : 0;
        const sel = d === date;
        const future = d > today;
        const isToday = d === today;
        const planned = future && entries.some((e) => e.date === d && e.planned);
        return (
          <button key={d} onClick={() => { haptic(); onSelect(d); }} aria-label={`${fromKey(d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}${isToday ? ' (today)' : future ? ' (plan meals)' : ''}`} className="relative flex flex-col items-center gap-2">
            <span className={cx('text-[13px] font-semibold', isToday ? 'text-accent' : sel ? 'text-ink' : 'text-dim')}>
              {isToday ? 'Today' : fromKey(d).toLocaleDateString(undefined, { weekday: 'short' })}
            </span>
            <Ring value={future ? 0 : v} size={40} stroke={3} dashed={future || v === 0} color="accent" track="line">
              <span
                className={cx(
                  'num grid h-[30px] w-[30px] place-items-center rounded-full text-[14px] font-bold',
                  sel ? 'bg-primary text-on-primary' : isToday ? 'bg-accent/15 text-accent' : future ? 'text-dim' : 'text-ink',
                )}
              >
                {fromKey(d).getDate()}
              </span>
            </Ring>
            {planned && <span className="absolute -bottom-1.5 h-1.5 w-1.5 rounded-full bg-accent" aria-hidden />}
          </button>
        );
      })}
    </div>
  );
}

/** Streak (consecutive days at goal ending today/yesterday) and goal days in the week of `date`. */
export function useGoalStats(date = todayKey()) {
  const entries = useStore((s) => s.entries);
  const goalHistory = useStore((s) => s.goalHistory);
  const profile = useStore((s) => s.profile);
  return useMemo(() => {
    const totals = new Map<string, number>();
    for (const e of entries) if (!e.planned) totals.set(e.date, (totals.get(e.date) ?? 0) + (e.food.per100.protein * e.grams) / 100);
    const hit = (d: string) => {
      const g = goalOn(d, goalHistory, profile);
      return g > 0 && (totals.get(d) ?? 0) >= g;
    };
    let d = todayKey();
    if (!hit(d)) d = addDays(d, -1);
    let streak = 0;
    // Flexible streaks: one missed day in any 7 doesn't reset it, as long as the day before was hit.
    let lastFreeze = -99;
    for (let i = 0; i < 3650; i++) {
      if (hit(d)) { streak++; d = addDays(d, -1); continue; }
      const before = addDays(d, -1);
      if (streak > 0 && i - lastFreeze >= 7 && hit(before)) { lastFreeze = i; d = before; continue; }
      break;
    }
    const weekHits = weekOf(date).filter(hit).length;
    return { streak, weekHits };
  }, [entries, goalHistory, profile, date]);
}

export const useStreak = () => useGoalStats().streak;


/** Home shows calories and four nutrients: these to start with, or any four the person picks. */
const HOME_MAX = 4;
function MacroCards({ totals, goal, targets, simple, date }: { totals: Totals; goal: number; targets: Targets | null; simple?: boolean; date: string }) {
  const eatenView = useStore((s) => s.settings.dashView) === 'eaten';
  const profile = useStore((s) => s.profile);
  const saved = useStore((s) => s.settings.homeNutrients) ?? DEFAULT_HOME;
  const [picking, setPicking] = useState(false);
  const waterMl = useStore((s) => s.water?.[date] ?? 0);
  const dayEntries = useStore((s) => s.entries);
  const details = useDetails(saved.some(isDetail) || picking);
  const noData = useMemo(() => missingAll(dayEntries.filter((e) => e.date === date)), [dayEntries, date, details]); // eslint-disable-line react-hooks/exhaustive-deps
  const waterTarget = waterGoal(profile?.bodyWeightKg, useStore((s) => s.settings.waterGoalMl));
  const [search, setSearch] = useState('');
  const updateSettings = useStore((s) => s.updateSettings);
  const catalogue = useMemo(() => {
    const t = totals as unknown as Record<string, number>;
    const inc = totals.incomplete as unknown as Record<string, boolean>;
    const GROUP_COLOR = { carbs: '#D9822B', fat: 'rgb(var(--fat))', minerals: '#5B8DEF', vitamins: '#4E9F6B', amino: 'rgb(var(--accent))', other: '#4E9F6B' } as const;
    const GROUP_ICON = { carbs: Wheat, fat: Droplet, minerals: Gem, vitamins: Leaf, amino: Drumstick, other: Leaf } as const;
    const c: Partial<Record<HomeNutrient, { label: string; eaten: number; target: number; color: string; icon: typeof Drumstick; unit: string; limit?: boolean; incomplete?: boolean }>> = {
      protein: { label: 'Protein', eaten: totals.protein, target: goal, color: 'rgb(var(--accent))', icon: Drumstick, unit: 'g' },
      carbs: { label: 'Carbs', eaten: totals.carbs, target: targets?.carbs ?? 0, color: 'rgb(var(--carbs))', icon: Wheat, unit: 'g', incomplete: totals.incomplete.carbs },
      fat: { label: 'Fat', eaten: totals.fat, target: targets?.fat ?? 0, color: 'rgb(var(--fat))', icon: Droplet, unit: 'g', incomplete: totals.incomplete.fat },
      fiber: { label: 'Fibre', eaten: totals.fiber, target: targets?.fiber ?? 0, color: '#4E9F6B', icon: Wheat, unit: 'g', incomplete: totals.incomplete.fiber },
      // Net carbs = carbs minus fibre (never below zero); flagged incomplete if either is missing for a food.
      water: { label: 'Water', eaten: waterMl, target: waterTarget, color: '#5B8DEF', icon: GlassWater, unit: 'ml' },
      netCarbs: { label: 'Net carbs', eaten: Math.max(0, totals.carbs - totals.fiber), target: targets ? Math.max(0, targets.carbs - targets.fiber) : 0, color: 'rgb(var(--carbs))', icon: Wheat, unit: 'g', incomplete: totals.incomplete.carbs || totals.incomplete.fiber },
    };
    for (const k of ALL_KEYS) {
      const n = NUTRIENTS[k];
      const target = reference(k, profile).amount ?? 0;
      c[k] = { label: n.label, eaten: t[k] ?? 0, target, color: GROUP_COLOR[n.group], icon: GROUP_ICON[n.group], unit: n.unit, limit: n.limit, incomplete: inc[k] };
    }
    return c as Record<HomeNutrient, NonNullable<(typeof c)['protein']>>;
  }, [totals, goal, targets, profile, waterMl, waterTarget]);
  const PICK_GROUPS: { title: string; keys: HomeNutrient[] }[] = [
    { title: 'Macronutrients', keys: ['protein', 'carbs', 'fat', 'fiber', 'netCarbs', 'water'] },
    ...(['carbs', 'fat', 'vitamins', 'minerals', 'amino', 'other'] as const).map((g) => ({ title: GROUP_TITLE[g], keys: [...keysIn(g)] as HomeNutrient[] })),
  ];
  // Up to four: picking one more swaps out the one chosen first.
  const toggle = (k: HomeNutrient) => {
    haptic();
    const on = saved.includes(k);
    if (on && saved.length === 1) { toast('Keep at least one nutrient on Home'); return; }
    const kept = saved.slice(-(HOME_MAX - 1));
    const next = on ? saved.filter((x) => x !== k) : [...kept, k];
    if (!on && saved.length >= HOME_MAX) toast(`Swapped ${saved.filter((x) => !kept.includes(x)).map((x) => catalogue[x]?.label ?? x).join(' and ')} for ${catalogue[k].label}`);
    const pri = useStore.getState().settings.priorityNutrients;
    // Keep "Nutrients I track" in step: the Home picks lead the person's own list.
    updateSettings({ homeNutrients: next, ...(pri?.length ? { priorityNutrients: [...next, ...pri.filter((x) => !next.includes(x) && x !== k)] } : {}) });
  };
  const needle = search.trim().toLowerCase();
  // Calories are the big number in the card above, so only the person's four are listed here.
  const kcalItem = { label: 'Calories', eaten: totals.kcal, target: targets?.kcal ?? 0, color: 'rgb(var(--accent))', icon: Flame, unit: ' kcal', limit: false, incomplete: totals.incomplete.kcal };
  const groups: { title: string; rows: [string, typeof kcalItem][] }[] = [
    { title: 'Nutrients', rows: (simple ? (['protein'] as HomeNutrient[]) : saved).filter((k) => catalogue[k]).map((k) => [k, catalogue[k] as typeof kcalItem]) },
  ];
  return (
    <div className="card mt-3 p-4" data-testid="nutrition-overview">
      {!simple && (
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <p className="text-[17px] font-bold">Nutrition overview</p>
          <button onClick={() => setPicking(true)} className="hit text-[13px] font-semibold text-accent" data-testid="choose-nutrients">Change</button>
        </div>
      )}
      {groups.map((g, gi) => (
      <div key={g.title} className={cx(gi > 0 && 'mt-3.5 border-t border-line pt-3')} data-testid={`overview-${g.title.toLowerCase().replace(/ /g, '-')}`}>
      <div className="space-y-2.5">
      {g.rows.map(([key, m]) => {
        const left = m.target - m.eaten;
        const star = m.incomplete ? '*' : '';
        const n1 = (v: number) => fmt(v, Math.abs(v) < 10 && v % 1 ? 1 : 0);
        const unknown = key !== 'kcal' && noData.has(key);
        return (
          <div key={m.label} data-testid="home-nutrient">
            <div className="flex items-center gap-2">
              <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full" style={{ background: `color-mix(in srgb, ${m.color} 14%, transparent)`, color: m.color }}><m.icon size={14} /></span>
              <p className="flex-1 text-[15px] font-semibold">{m.label}</p>
              {unknown
                ? <p className="text-[14px] text-dim" title="None of today’s foods have a value for this in the source data">no data yet</p>
                : m.target && eatenView
                ? <p className="num text-[15px] font-bold">{n1(m.eaten)}{star}<span className="text-[13px] font-medium text-silver"> / {n1(m.target)}{m.unit}{m.limit ? ' limit' : ''}</span></p>
                : <p className="num text-[15px] font-bold">{m.target ? `${n1(Math.abs(left))}${m.unit}` : `${n1(m.eaten)}${m.unit}`}{star}<span className="ml-1 text-[13px] font-medium text-silver">{m.target ? (left < 0 ? 'over' : m.limit ? 'under limit' : 'left') : 'eaten'}</span></p>}
            </div>
            <div className="ml-9 mt-1 h-1.5 overflow-hidden rounded-full bg-raised">
              <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.min(100, m.target ? (m.eaten / m.target) * 100 : 0)}%`, backgroundColor: m.color }} />
            </div>
          </div>
        );
      })}
      </div>
      </div>
      ))}
      <Link to={`/all-nutrients?date=${date}`} className="mt-4 flex h-12 items-center justify-center gap-1.5 rounded-full bg-accent/10 text-[15px] font-bold text-accent transition active:scale-[.98]" data-testid="view-all-nutrients">See all vitamins and minerals <ChevronRight size={17} /></Link>
      <div className="mt-3 flex items-center justify-center text-[14px] font-semibold text-silver">
        <Link to="/settings?s=you&edit=1" className="hit">Edit targets</Link>
      </div>
      {!simple && (
        <>
          <Sheet open={picking} onClose={() => { setPicking(false); setSearch(''); }} title="Nutrients on Home">
            <div data-testid="nutrient-picker">
              {saved.join() !== DEFAULT_HOME.join() && <button onClick={() => { haptic(); const pri = useStore.getState().settings.priorityNutrients; updateSettings({ homeNutrients: DEFAULT_HOME, ...(pri?.length ? { priorityNutrients: [...DEFAULT_HOME, ...pri.filter((x) => !DEFAULT_HOME.includes(x as HomeNutrient))] } : {}) }); toast('Back to protein, carbs, iron and fibre'); }} className="hit float-right ml-3 text-[13px] font-semibold text-accent" data-testid="nutrients-reset">Reset</button>}
              <p className="text-sm text-silver">Calories always show. Pick any <b className="text-ink">four</b> nutrients ({Math.min(saved.length, HOME_MAX)} of 4). Everything stays in the Diary under Nutrients.</p>
              <label className="mt-3 flex h-11 items-center gap-2 rounded-2xl bg-raised px-3">
                <SearchIcon size={16} className="text-silver" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search nutrients (iron, B12, omega-3…)" aria-label="Search nutrients" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none" data-testid="nutrient-search" />
              </label>
              {PICK_GROUPS.map((g) => {
                const keys = g.keys.filter((k) => catalogue[k] && (!needle || catalogue[k].label.toLowerCase().includes(needle) || k.toLowerCase().includes(needle)));
                if (!keys.length) return null;
                return (
                  <div key={g.title} className="mt-4">
                    <p className="text-[13px] font-semibold text-silver">{g.title}</p>
                    <div className="mt-1.5 flex flex-wrap gap-2">
                      {keys.map((k) => {
                        const on = saved.includes(k);
                        return <button key={k} aria-pressed={on} onClick={() => toggle(k)} className={cx('chip !h-10', on && 'chip-on')} data-testid={`pick-${k}`}>{on && <Check size={14} strokeWidth={3} />}{catalogue[k].label}</button>;
                      })}
                    </div>
                  </div>
                );
              })}
              <p className="mt-4 text-[13px] text-dim">Not measured by official food tables, so we don’t guess: {NOT_MEASURED.join(', ').toLowerCase()}.</p>
              <Link to="/nutrients" onClick={() => setPicking(false)} className="mt-3 inline-block text-sm font-semibold text-accent" data-testid="open-nutrients-page">Order your nutrients and profiles →</Link>
            </div>
          </Sheet>
        </>
      )}
    </div>
  );
}

/** After a few days away: a friendly restart, never a broken-streak scolding or a demand to backfill. */
/** Green (default) or pink, right on Home so everyone sees there's a choice. Also in Profile. */

function WelcomeBack() {
  const entries = useStore((s) => s.entries);
  const name = useStore((s) => s.profile?.name);
  // Just signed back in? The "restored" card already says welcome back: never show two.
  const [hidden, setHidden] = useState(() => { try { return sessionStorage.getItem('provora-restored') === '1'; } catch { return false; } });
  const last = useMemo(() => entries.reduce((m, e) => (e.date > m ? e.date : m), ''), [entries]);
  const today = todayKey();
  if (hidden || !last || last >= addDays(today, -2)) return null;
  return (
    <div className="card mt-4 p-5">
      <p className="text-[17px] font-bold">Welcome back{name ? `, ${name}` : ''}</p>
      <p className="mt-1 text-sm leading-relaxed text-silver">Good to see you. No need to fill in the days you missed — just pick up with your next meal. Your progress and history are all still here.</p>
      <div className="mt-4 flex gap-2">
        <Link to="/add" className="btn-primary !h-12 flex-1 text-sm">Log a meal</Link>
        <button onClick={() => setHidden(true)} className="btn-ghost !h-12 !px-5 text-sm">Not now</button>
      </div>
    </div>
  );
}

/** Same breakfast as yesterday? One tap copies yesterday's foods (same meals and weights) to today. */
function CopyYesterday() {
  const entries = useStore((s) => s.entries);
  const addEntry = useStore((s) => s.addEntry), removeEntry = useStore((s) => s.removeEntry);
  const [choosing, setChoosing] = useState(false);
  const y = addDays(todayKey(), -1);
  const list = useMemo(() => entries.filter((e) => e.date === y), [entries, y]);
  if (!list.length) return null;
  const kcal = sumEntries(list).kcal;
  const copy = (chosen: LogEntry[]) => {
    if (tappedTwice('yesterday')) return;
    haptic([10, 30, 10]);
    const plate = freshPlates();
    const made = chosen.map((e) => addEntry({ date: todayKey(), meal: e.meal, food: { ...e.food, id: e.foodId, category: '', portions: [] } as Food, grams: e.grams, measure: e.measure, plate: plate(e.plate) }));
    toast(`Copied ${made.length} food${made.length > 1 ? 's' : ''} from yesterday`, { action: { label: 'Undo', run: () => made.forEach((x) => removeEntry(x.id)) } });
  };
  return (
    <div className="mt-2 flex h-12 w-full overflow-hidden rounded-2xl bg-surface text-sm font-semibold" style={{ boxShadow: 'var(--shadow)' }}>
      <button onClick={() => copy(list)} className="flex min-w-0 flex-1 items-center justify-center gap-2 pl-3"><Copy size={16} className="shrink-0" /> <span className="truncate">Copy yesterday’s meals · {energy(kcal)}</span></button>
      <button onClick={() => { haptic(); setChoosing(true); }} className="shrink-0 border-l border-line px-4 text-accent" aria-label="Change yesterday’s meals before copying" data-testid="yesterday-edit">Edit</button>
      <CopyEditSheet list={choosing ? list : null} title="Copy from yesterday" cta="Copy to today" onClose={() => setChoosing(false)} onCopy={copy} />
    </div>
  );
}

/** After signing in to an account that already has answers: explain why setup was skipped, and offer to redo it. */
function Restored() {
  const name = useStore((s) => s.profile?.name);
  const [show, setShow] = useState(() => { try { return sessionStorage.getItem('provora-restored') === '1'; } catch { return false; } });
  if (!show) return null;
  const close = () => { try { sessionStorage.removeItem('provora-restored'); } catch { /* ignore */ } setShow(false); };
  return (
    <div className="card mt-4 p-5">
      <p className="text-[17px] font-bold">Welcome back{name ? `, ${name}` : ''}</p>
      <p className="mt-1 text-sm leading-relaxed text-silver">This account already had your goals and history, so we restored them instead of asking the setup questions again.</p>
      <div className="mt-4 flex gap-2">
        <button onClick={close} className="btn-primary !h-12 flex-1 text-sm">Looks right</button>
        <button
          onClick={() => {
            if (!confirm('Answer the setup questions again? Your food log and history stay.')) return;
            close();
            useStore.setState({ profile: null });
          }}
          className="btn-ghost !h-12 !px-4 text-sm"
        >
          Redo setup
        </button>
      </div>
    </div>
  );
}

/** "Welcome back, Zainab": the person's first name at the top of Home, with a hello that fits the time of day. */
function Greeting({ name, date }: { name?: string; date: string }) {
  const first = name?.trim().split(/\s+/)[0];
  const h = new Date().getHours();
  const hello = h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  return (
    <div className="mt-4 flex items-center justify-between gap-3" data-testid="home-greeting">
      <div className="min-w-0">
        <h1 className="page-title [overflow-wrap:anywhere]">{hello}{first ? `, ${first}` : ''}</h1>
        <p className="text-[14px] text-silver">{fromKey(date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
      </div>
      <ColourDots />
    </div>
  );
}
