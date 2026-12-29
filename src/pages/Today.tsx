import { PhotoDiary } from '@/components/PhotoDiary';
import { WaterCard, waterGoal } from '@/components/Water';
import { SwipeAway } from '@/components/Swipe';
import { Logo } from '@/components/Logo';
import { useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Check, ChevronRight, Copy, Droplet, Drumstick, Flame, Gem, GlassWater, Leaf, Plus, Search as SearchIcon, Wheat } from 'lucide-react';
import { useStore, goalOn } from '@/store/useStore';
import { useDay, useFoodLookup } from '@/lib/hooks';
import { freshPlates } from '@/lib/plates';
import { addDays, fromKey, relativeDay, todayKey, weekOf } from '@/lib/dates';
import { missingAll, sumEntries, type Totals } from '@/lib/nutrition';
import { adjustTargets } from '@/lib/dayTargets';
import { NutrientSources } from '@/components/NutrientSources';
import { dailyTargets, type Targets } from '@/lib/energy';
import { DV_NOTE, MacroBar, NutrientList } from '@/components/Nutrients';
import type { Food, LogEntry } from '@/lib/types';
import { SleepCard } from '@/components/Sleep';
import { MovementCard } from '@/components/Movement';
import { FastingCard } from '@/components/Fasting';
import type { HomeNutrient } from '@/lib/types';
import { Pill, Ring, Sheet, cx, fmt } from '@/components/ui';
import { BrandName, CountUp, haptic, tappedTwice, toast } from '@/components/fx';
import { EXTRA_KEYS, NUTRIENTS } from '@/lib/nutrients';
import { ironTarget } from '@/lib/iron';
import { loggingStreak } from '@/lib/streak';
import { PlanCheckSheet, PlanDueCard } from '@/components/PlanCheck';
import { GroceryShortcut } from '@/components/GroceryShortcut';
import { Suggestions } from '@/components/Suggestions';
import { QuickActions } from '@/components/QuickActions';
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
  // Fasting shows on Home only while a fast is running (start one from the + menu or Progress).
  const fastRunning = useStore((s) => (s.fasts ?? []).some((f) => !f.end));
  const { streak } = useGoalStats(date);
  void streak;
  const allEntries = useStore((s) => s.entries);
  const logStreak = useMemo(() => loggingStreak(allEntries, todayKey()).current, [allEntries]);
  const gentle = useStore((s) => !!s.settings.gentle);
  const simple = useStore((s) => s.settings.tracking === 'simple');
  const photoDiary = useStore((s) => s.settings.tracking === 'photo');
  const quietAi = useStore((s) => !!s.settings.quietAi);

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
        <Greeting name={profile?.name} />
      </header>

      {(goal > 400 || (profileWeight ?? 0) > 300) && (
        <Link to="/profile?edit=1" className="mb-4 flex items-center gap-3 rounded-[22px] bg-danger/10 p-4 text-danger">
          <span className="flex-1 text-sm font-medium">Your daily target ({fmt(goal)} g) looks too high — your body weight may be mistyped. Tap to fix it.</span>
          <span className="rounded-full bg-danger px-3 py-1.5 text-xs font-semibold text-white">Fix</span>
        </Link>
      )}

      <div className="mb-2 flex items-center justify-between px-1">
        <p className="text-[14px] font-semibold text-silver">{fromKey(date).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</p>
        <span className="flex items-center gap-4"><Link to="/insights?focus=insights" className="hit text-[14px] font-semibold text-accent" data-testid="home-view-all">View all</Link></span>
      </div>
      <WeekStrip date={date} onSelect={setDate} />
      {!isToday && (
        <div className="mt-4 flex items-center gap-3 rounded-[22px] bg-accent/10 px-4 py-3">
          <span className="min-w-0 flex-1 text-[15px] font-semibold text-accent">{date > today ? 'Planning' : 'Viewing'} {fromKey(date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</span>
          <Link to={`/add?date=${date}`} className="shrink-0 rounded-full bg-accent px-3.5 py-1.5 text-sm font-bold text-white">{date > today ? '+ Plan food' : '+ Add food'}</Link>
          <button onClick={() => setDate(today)} className="shrink-0 text-sm font-semibold text-accent">Today</button>
        </div>
      )}
      {date <= today && <div className="mt-4"><QuickActions dateQuery={isToday ? "" : `?date=${date}`} /></div>}
      {isToday && <SwipeAway id="restored"><Restored /></SwipeAway>}
      {isToday && <SwipeAway id={`welcome-${date}`}><WelcomeBack /></SwipeAway>}

      <div className="">
      <div>
      {photoDiary ? <PhotoDiary entries={entries} date={date} /> : (
        <>
          <HeroCard totals={totals} goal={goal} targets={targets} entries={entries} burned={burned} addBurned={addBurned} />
          <MacroCards totals={totals} goal={goal} targets={targets} simple={simple} date={date} />
          <div className="mt-2 flex justify-end px-1"><Link to="/settings?edit=1" className="hit text-sm font-semibold text-accent">Edit targets</Link></div>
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
        {isToday && <SwipeAway id={`grocery-${date}`}><GroceryShortcut /></SwipeAway>}
        {entries.length === 0 && (
          <>
          <SwipeAway id={`empty-${date}`} close>
            <Link to={`/add${!isToday ? `?date=${date}` : ''}`} draggable={false} className="card flex items-center gap-4 p-4 pr-11 transition active:scale-[.99]" data-testid="empty-card">
              <span className="grid h-14 w-14 shrink-0 place-items-center rounded-[18px] bg-primary text-on-primary"><Plus size={24} strokeWidth={2.6} /></span>
              <span>
                <span className="block font-semibold">You haven’t logged anything yet</span>
                <span className="block text-sm font-medium text-silver">Tap + to scan, search or describe a meal. Swipe to hide.</span>
              </span>
            </Link>
          </SwipeAway>
          {isToday && <SwipeAway id={`copy-yesterday-${date}`}><CopyYesterday /></SwipeAway>}
          </>
        )}
      </section>
      </div>

      <ExerciseList date={date} />
      {isToday && !quietAi && <SwipeAway id={`suggestions-${date}`} className="mt-2"><Suggestions remaining={Math.max(0, goal - totals.protein)} kcalLeft={targets ? targets.kcal - totals.kcal : undefined} /></SwipeAway>}
      {/* Water and sleep together: water first. */}
      <div className="card mt-4 overflow-hidden" data-testid="water-sleep"><WaterCard date={date} bare /><SleepCard date={date} bare /></div>
      <MovementCard date={date} />
      {isToday && fastRunning && <FastingCard />}

      <PlanCheckSheet entry={checking} onClose={() => setChecking(null)} />
      <FoodSheet food={editing ? entryAsFood(editing, lookup) : null} entry={editing ?? undefined} date={date} onClose={() => setEditing(null)} />
    </div>
  );
}

/**
 * The day's calorie gauge: a clean, flat arc on the green card — a soft track, a solid white
 * fill with round ends (amber when over). Without a calorie goal the track is dotted.
 */
function Gauge({ pct, over, hasGoal }: { pct: number; over: boolean; hasGoal: boolean }) {
  const R = 84, C = Math.PI * R; // half-circle arc length
  const arc = `M ${100 - R} 100 A ${R} ${R} 0 0 1 ${100 + R} 100`;
  return (
    <svg viewBox="0 0 200 112" className="w-full" aria-hidden>
      <path d={arc} fill="none" stroke="rgb(255 255 255 / 0.24)" strokeWidth="14" strokeLinecap="round" strokeDasharray={hasGoal ? undefined : '0.1 14.5'} />
      {hasGoal && pct > 0 && (
        <path d={arc} fill="none" stroke={over ? 'rgb(255 214 120)' : '#fff'} strokeWidth="14" strokeLinecap="round" strokeDasharray={`${C * pct} ${C}`} style={{ filter: 'drop-shadow(0 3px 3px rgb(0 0 0 / .28))', transition: 'stroke-dasharray .6s ease' }} />
      )}
    </svg>
  );
}

function HeroCard({ totals, goal, targets, entries, burned = 0, addBurned }: { totals: Totals; goal: number; targets: Targets | null; entries: LogEntry[]; burned?: number; addBurned?: boolean }) {
  const [allNutrients, setAllNutrients] = useState(false);
  // Show what's left (default) or what's been eaten; remembered.
  const view = useStore((s) => s.settings.dashView) ?? 'left';
  const updateSettings = useStore((s) => s.updateSettings);
  // Calories are always shown.
  const showLeft = !!targets && view === 'left';
  const kcalLeft = targets ? targets.kcal - totals.kcal : 0;
  const kcalPct = targets ? totals.kcal / targets.kcal : 0;
  const over = !!targets && kcalLeft < 0;
  const unitWord = 'kcal';

  // Nutivili AI's signature: an evergreen "fuel gauge" for the day.
  const pct = Math.max(0, Math.min(1, kcalPct));
  return (
    <section className="mt-3 overflow-hidden rounded-[24px] px-4 pb-3 pt-3 text-white" data-testid="hero" style={{ background: 'linear-gradient(140deg, rgb(var(--hero-a)) 0%, rgb(var(--hero-b)) 60%, rgb(var(--hero-c)) 100%)', boxShadow: '0 14px 30px -14px rgb(var(--hero-b) / 0.55)' }}>
      <div className="relative mx-auto w-[150px]">
        <Gauge pct={pct} over={over} hasGoal={!!targets} />
        <div className="absolute inset-x-0 bottom-0 text-center">
          <CountUp value={showLeft ? Math.abs(Math.round(kcalLeft)) : Math.round(totals.kcal)} className={cx('num font-extrabold leading-none', Math.abs(kcalLeft) >= 10000 ? 'text-[24px]' : 'text-[28px]')} />
          <p className="text-[11.5px] font-semibold opacity-90">{showLeft ? (over ? `${unitWord} over` : `${unitWord} left`) : `${unitWord} eaten`}</p>
        </div>
      </div>
      {targets ? (
        <div className="mt-2 grid grid-cols-3 gap-2 text-center">
          {showLeft
            ? <div><p className="num text-[15px] font-bold leading-tight">{fmt(totals.kcal)}{totals.incomplete.kcal && '*'}</p><p className="text-xs opacity-85">Eaten</p></div>
            : <div><p className="num text-[15px] font-bold leading-tight">{fmt(Math.abs(kcalLeft))}</p><p className="text-xs opacity-85">{over ? 'Over' : 'Left'}</p></div>}
          <div className="border-x border-white/25"><p className="num text-[15px] font-bold leading-tight">{fmt(targets.kcal)}</p><p className="text-xs opacity-85">Goal</p></div>
          <div><p className="num text-[15px] font-bold leading-tight">{burned > 0 ? `${addBurned ? '+' : ''}${fmt(burned)}` : '0'}</p><p className="text-xs opacity-85">Burned</p></div>
        </div>
      ) : (
        <Link to="/profile?edit=1" className="mt-3 block text-center text-sm font-semibold underline">Add height & age for a calorie goal</Link>
      )}
      {totals.incomplete.kcal && (
        <p className="mt-2 text-center text-[12px] leading-snug opacity-90">* Some food you logged has no calorie value in its source data, so this total may be low. Tap the food to check or add values.</p>
      )}
      {totals.protein >= goal && goal > 0 && (
        <p className="mt-2 flex items-center justify-center gap-1.5 text-xs font-semibold"><Check size={13} strokeWidth={3} /> Protein goal hit</p>
      )}
      <div className="mt-2.5 flex items-center justify-between gap-2">
        {targets ? (
          <div className="flex rounded-full bg-white/15 p-0.5" role="group" aria-label="Show calories">
            {(['eaten', 'left'] as const).map((v) => (
              <button key={v} onClick={() => updateSettings({ dashView: v })} aria-pressed={view === v} className={cx('h-7 rounded-full px-3 text-[12.5px] font-semibold transition', view === v ? 'bg-white text-[rgb(var(--hero-b))]' : 'text-white/90')}>{v === 'eaten' ? 'Consumed' : 'Remaining'}</button>
            ))}
          </div>
        ) : <span />}
        <button onClick={() => setAllNutrients(true)} className="flex h-7 items-center gap-0.5 rounded-full bg-white/20 px-2.5 text-[12.5px] font-semibold text-white">All nutrients <ChevronRight size={14} /></button>
      </div>

      <Sheet open={allNutrients} onClose={() => setAllNutrients(false)} title="All nutrients">
        <p className="text-[12px] font-bold uppercase tracking-wide text-silver">Calories</p>
        <p className="num mt-1 text-[22px] font-extrabold" data-testid="sheet-kcal">{fmt(totals.kcal)}{totals.incomplete.kcal && '*'}<span className="text-[14px] font-medium text-silver">{targets ? ` / ${fmt(targets.kcal)} kcal` : ' kcal'}</span></p>
        <p className="mb-2 mt-4 text-[12px] font-bold uppercase tracking-wide text-silver">Macros</p>
        <div className="space-y-3">
          <MacroBar label="Protein" value={totals.protein} target={goal} color="protein" />
          <MacroBar label="Carbs" value={totals.carbs} target={targets?.carbs} color="carbs" incomplete={totals.incomplete.carbs} />
          <MacroBar label="Fat" value={totals.fat} target={targets?.fat} color="fat" incomplete={totals.incomplete.fat} />
          <MacroBar label="Fibre" value={totals.fiber} target={targets?.fiber} color="fiber" incomplete={totals.incomplete.fiber} />
        </div>
        <div className="mt-4"><NutrientList values={totals} incomplete={totals.incomplete} /></div>
        <div className="mt-5"><NutrientSources entries={entries} /></div>
        {Object.values(totals.incomplete).some(Boolean) && <p className="mt-3 text-[12px] leading-snug text-silver">* Some foods you logged have no value for this nutrient in their source data, so the total may be lower than what you really ate.</p>}
        <p className="mt-3 text-[12px] leading-snug text-dim">{DV_NOTE}</p>
      </Sheet>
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
        const hit = v >= 1;
        const sel = d === date;
        const future = d > today;
        const isToday = d === today;
        const planned = future && entries.some((e) => e.date === d && e.planned);
        return (
          <button key={d} onClick={() => { haptic(); onSelect(d); }} aria-label={`${fromKey(d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}${isToday ? ' (today)' : future ? ' (plan meals)' : ''}`} className="relative flex flex-col items-center gap-2">
            <span className={cx('text-[12px] font-semibold', isToday ? 'text-accent' : sel ? 'text-ink' : 'text-dim')}>
              {isToday ? 'Today' : fromKey(d).toLocaleDateString(undefined, { weekday: 'short' })}
            </span>
            <Ring value={future ? 0 : v} size={40} stroke={3} dashed={future || v === 0} color={hit ? 'accent' : 'ink'} track="line">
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


/** Protein, carbs and fat as three bars in one card (grams left). */
/** Always on Home: protein, carbs and fat. The person picks exactly two more. */
const CORE: HomeNutrient[] = ['protein', 'carbs', 'fat'];
const DEFAULT_HOME: HomeNutrient[] = ['protein', 'carbs', 'fat', 'fiber', 'iron'];
/** Nutrients the user asked for that no food table we use reports yet (shown honestly, never guessed). */
const NOT_IN_DATA = 'Soluble and insoluble fibre, chromium, molybdenum, fluoride, chloride, choline and caffeine aren’t in our food tables yet, so they can’t be tracked without guessing.';

function MacroCards({ totals, goal, targets, simple, date }: { totals: Totals; goal: number; targets: Targets | null; simple?: boolean; date: string }) {
  const eatenView = useStore((s) => s.settings.dashView) === 'eaten';
  const profile = useStore((s) => s.profile);
  // Protein, carbs and fat always show; the person picks exactly two more (any nutrient we track).
  const saved = useStore((s) => s.settings.homeNutrients) ?? DEFAULT_HOME;
  const extras: HomeNutrient[] = saved.filter((k) => !CORE.includes(k)).slice(0, 2);
  const waterMl = useStore((s) => s.water?.[date] ?? 0);
  const dayEntries = useStore((s) => s.entries);
  const noData = useMemo(() => missingAll(dayEntries.filter((e) => e.date === date)), [dayEntries, date]);
  const waterTarget = waterGoal(profile?.bodyWeightKg, useStore((s) => s.settings.waterGoalMl));
  const [search, setSearch] = useState('');
  const updateSettings = useStore((s) => s.updateSettings);
  const [picking, setPicking] = useState(false);
  const catalogue = useMemo(() => {
    const t = totals as unknown as Record<string, number>;
    const inc = totals.incomplete as unknown as Record<string, boolean>;
    const GROUP_COLOR = { carbs: '#D9822B', fat: 'rgb(var(--fat))', minerals: '#5B8DEF', vitamins: '#4E9F6B' } as const;
    const GROUP_ICON = { carbs: Wheat, fat: Droplet, minerals: Gem, vitamins: Leaf } as const;
    const c: Partial<Record<HomeNutrient, { label: string; eaten: number; target: number; color: string; icon: typeof Drumstick; unit: string; limit?: boolean; incomplete?: boolean }>> = {
      protein: { label: 'Protein', eaten: totals.protein, target: goal, color: 'rgb(var(--accent))', icon: Drumstick, unit: 'g' },
      carbs: { label: 'Carbs', eaten: totals.carbs, target: targets?.carbs ?? 0, color: 'rgb(var(--carbs))', icon: Wheat, unit: 'g', incomplete: totals.incomplete.carbs },
      fat: { label: 'Fat', eaten: totals.fat, target: targets?.fat ?? 0, color: 'rgb(var(--fat))', icon: Droplet, unit: 'g', incomplete: totals.incomplete.fat },
      fiber: { label: 'Fibre', eaten: totals.fiber, target: targets?.fiber ?? 0, color: '#4E9F6B', icon: Wheat, unit: 'g', incomplete: totals.incomplete.fiber },
      // Net carbs = carbs minus fibre (never below zero); flagged incomplete if either is missing for a food.
      water: { label: 'Water', eaten: waterMl, target: waterTarget, color: '#5B8DEF', icon: GlassWater, unit: 'ml' },
      netCarbs: { label: 'Net carbs', eaten: Math.max(0, totals.carbs - totals.fiber), target: targets ? Math.max(0, targets.carbs - targets.fiber) : 0, color: 'rgb(var(--carbs))', icon: Wheat, unit: 'g', incomplete: totals.incomplete.carbs || totals.incomplete.fiber },
    };
    for (const k of EXTRA_KEYS) {
      const n = NUTRIENTS[k];
      const target = k === 'iron' ? ironTarget(profile) ?? n.dv ?? 0 : n.dv ?? 0;
      c[k] = { label: n.label, eaten: t[k] ?? 0, target, color: GROUP_COLOR[n.group], icon: GROUP_ICON[n.group], unit: n.unit, limit: n.limit, incomplete: inc[k] };
    }
    return c as Record<HomeNutrient, NonNullable<(typeof c)['protein']>>;
  }, [totals, goal, targets, profile, waterMl, waterTarget]);
  const PICK_GROUPS: { title: string; keys: HomeNutrient[] }[] = [
    { title: 'Macronutrient-related', keys: ['fiber', 'netCarbs', 'sugar', 'addedSugar', 'starch', 'satFat', 'transFat', 'monoFat', 'polyFat', 'omega3', 'omega6', 'cholesterol'] },
    { title: 'Vitamins', keys: ['vitA', 'vitC', 'vitD', 'vitE', 'vitK', 'thiamin', 'riboflavin', 'niacin', 'pantothenic', 'vitB6', 'biotin', 'folate', 'vitB12'] },
    { title: 'Minerals', keys: ['calcium', 'iron', 'magnesium', 'phosphorus', 'potassium', 'sodium', 'zinc', 'copper', 'manganese', 'selenium', 'iodine'] },
    { title: 'Other', keys: ['water'] },
  ];
  // Exactly two extras: picking a third swaps out the one chosen first.
  const toggle = (k: HomeNutrient) => {
    haptic();
    const on = extras.includes(k);
    let next: HomeNutrient[];
    if (on) next = extras.filter((x) => x !== k);
    else if (extras.length >= 2) { next = [extras[1], k]; toast(`Swapped ${catalogue[extras[0]].label} for ${catalogue[k].label}`); }
    else next = [...extras, k];
    const pri = useStore.getState().settings.priorityNutrients;
    // Keep "Nutrients I track" in step: the two Home picks lead the person's own list.
    updateSettings({ homeNutrients: [...CORE, ...next], ...(pri?.length ? { priorityNutrients: [...next, ...pri.filter((x) => !next.includes(x) && x !== k)] } : {}) });
  };
  const needle = search.trim().toLowerCase();
  // Calories first and on their own, then a "Macros" group, then the two the person picked.
  const kcalItem = { label: 'Calories', eaten: totals.kcal, target: targets?.kcal ?? 0, color: 'rgb(var(--accent))', icon: Flame, unit: ' kcal', limit: false, incomplete: totals.incomplete.kcal };
  const groups: { title: string; rows: [string, typeof kcalItem][] }[] = [
    { title: 'Calories', rows: [['kcal', kcalItem]] },
    { title: 'Macros', rows: (simple ? (['protein'] as HomeNutrient[]) : CORE).filter((k) => catalogue[k]).map((k) => [k, catalogue[k] as typeof kcalItem]) },
    ...(simple || !extras.length ? [] : [{ title: 'Other nutrients', rows: extras.filter((k) => catalogue[k]).map((k) => [k, catalogue[k] as typeof kcalItem] as [string, typeof kcalItem]) }]),
  ];
  return (
    <div className="card mt-3 p-4" data-testid="nutrition-overview">
      {!simple && (
        <div className="mb-2.5 flex items-center justify-between gap-2">
          <p className="text-[16px] font-bold">Nutrition overview</p>
          <button onClick={() => setPicking(true)} className="hit text-[13px] font-semibold text-accent" data-testid="choose-nutrients">Choose what shows</button>
        </div>
      )}
      {groups.map((g, gi) => (
      <div key={g.title} className={cx(gi > 0 && 'mt-3.5 border-t border-line pt-3')} data-testid={`overview-${g.title.toLowerCase().replace(/ /g, '-')}`}>
      <p className="mb-2 text-[12px] font-bold uppercase tracking-wide text-silver">{g.title}</p>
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
      {!simple && <Link to={`/history?date=${date}&focus=nutrients`} className="mt-3 block text-center text-[14px] font-semibold text-accent" data-testid="view-all-nutrients">View all nutrients ›</Link>}
      {!simple && (
        <>
          <Sheet open={picking} onClose={() => { setPicking(false); setSearch(''); }} title="Nutrients on Home">
            <div data-testid="nutrient-picker">
              <p className="text-sm text-silver">Calories, protein, carbs and fat always show. Pick any <b className="text-ink">two</b> more ({extras.length} of 2). Everything stays in the Diary under “All nutrients”.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {CORE.map((k) => <span key={k} className="chip chip-on !h-10 opacity-70" aria-disabled="true"><Check size={14} strokeWidth={3} />{catalogue[k].label} · always</span>)}
              </div>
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
                        const on = extras.includes(k);
                        return <button key={k} aria-pressed={on} onClick={() => toggle(k)} className={cx('chip !h-10', on && 'chip-on')} data-testid={`pick-${k}`}>{on && <Check size={14} strokeWidth={3} />}{catalogue[k].label}</button>;
                      })}
                    </div>
                  </div>
                );
              })}
              <p className="mt-4 text-[13px] text-dim">{NOT_IN_DATA}</p>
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
  const addEntry = useStore((s) => s.addEntry);
  const y = addDays(todayKey(), -1);
  const list = useMemo(() => entries.filter((e) => e.date === y), [entries, y]);
  if (!list.length) return null;
  const kcal = sumEntries(list).kcal;
  return (
    <button
      onClick={() => {
        if (tappedTwice('yesterday')) return;
        haptic([10, 30, 10]);
        const plate = freshPlates();
        list.forEach((e) => addEntry({ date: todayKey(), meal: e.meal, food: { ...e.food, id: e.foodId, category: '', portions: [] } as Food, grams: e.grams, plate: plate(e.plate) }));
        toast(`Copied ${list.length} food${list.length > 1 ? 's' : ''} from yesterday — edit anything that changed`);
      }}
      className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-surface text-sm font-semibold"
      style={{ boxShadow: 'var(--shadow)' }}
    >
      <Copy size={16} /> Copy yesterday’s meals · {fmt(kcal)} kcal
    </button>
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
function Greeting({ name }: { name?: string }) {
  const first = name?.trim().split(/\s+/)[0];
  const h = new Date().getHours();
  const hello = h < 5 ? 'Good evening' : h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
  return (
    <div className="mt-4 flex items-start justify-between gap-3" data-testid="home-greeting">
      <div className="min-w-0">
        <p className="text-[24px] font-extrabold leading-tight tracking-tight">Welcome back{first ? `, ${first}` : ''}</p>
        <p className="mt-0.5 text-[14px] text-silver">{hello}! Here’s your day.</p>
      </div>
      <ColourSwitch />
    </div>
  );
}

/** Green or pink, right on Home. */
function ColourSwitch() {
  const accent = useStore((s) => s.settings.accent ?? 'green');
  const update = useStore((s) => s.updateSettings);
  return (
    <div className="mt-1 flex shrink-0 items-center gap-1.5 rounded-full bg-surface p-1" style={{ boxShadow: 'var(--shadow)' }} role="radiogroup" aria-label="App colour">
      {([['green', '#16a34a'], ['pink', '#db2777']] as const).map(([c, hex]) => (
        <button key={c} role="radio" aria-checked={accent === c} aria-label={c === 'green' ? 'Green' : 'Pink'} onClick={() => update({ accent: c })} className={cx('h-7 w-7 rounded-full transition', accent === c ? 'ring-2 ring-ink ring-offset-2 ring-offset-surface' : 'opacity-70')} style={{ background: hex }} />
      ))}
    </div>
  );
}
