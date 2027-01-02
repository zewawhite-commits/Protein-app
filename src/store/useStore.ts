/**
 * App state, persisted to localStorage. This is the single data layer the UI
 * talks to, so it can later be backed by a server (e.g. Supabase) without
 * touching the screens.
 */
import { fileWorkout, inUse, keepVersion, withStatus, type PlanStatus, type SavedWorkout, type WellnessPlan } from '@/lib/planShelf';
import { setOwnMeasures } from '@/lib/units';
import { fromTrash, toTrash } from '@/lib/trash';
import type { WorkoutPlan } from '@/lib/workout';
import type { Recipe } from '@/lib/recipe';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { safeStorage } from '@/lib/safeStorage';
import type { DayNote, FavWorkout, SleepEntry, CustomFood, Food, LogEntry, Meal, Profile, ProgressPhoto, SavedMeal, SavedPlan, Settings, WeightEntry, MeasurementEntry, FoodGroup } from '@/lib/types';
import { dailyGoal, safeGrams } from '@/lib/nutrition';
import { todayKey } from '@/lib/dates';
import { deletePhoto } from '@/lib/photos';
import { dayPartNow, type DayPart, type WaterDrink } from '@/lib/water';
import type { Fast, StepDay } from '@/lib/activity';
import { burnedKcal, type ExerciseEntry, type ExerciseType, type Routine } from '@/lib/exercise';
import { guardWrite } from '@/lib/gate';
import { setRecipeLookup } from '@/lib/nutrientDetails';
import { metKcal } from '@/lib/workoutTimeline';

/** Foods from the live sources (not in the bundled database) are kept on the phone once used, so they work offline and need no new lookup. */
const isRemote = (food: { source: string; id: string }) => food.source === 'off' || food.source === 'usda-branded' || food.source === 'usda-foundation' || food.id.startsWith('cook:');
import { elapsed, type ActiveWorkout, type CustomExercise, type LiveSet, type WorkoutLog } from '@/lib/liveWorkout';
import { isOpen, isWorkout, type CookSave, type RecipeCollection, type ScheduledWorkout } from '@/lib/schedule';

interface State {
  profile: Profile | null;
  settings: Settings;
  entries: LogEntry[];
  customFoods: CustomFood[];
  /** Goal in effect from each date onward: { 'YYYY-MM-DD': grams }. Keeps history honest when the goal changes. */
  goalHistory: Record<string, number>;
  recentFoodIds: string[];
  favoriteFoodIds: string[];
  /** Products fetched live (Open Food Facts) that the user logged or starred, so recents/favourites resolve offline. */
  remoteFoods: Record<string, Food>;
  savedMeals: SavedMeal[];
  weights: WeightEntry[];
  exercises: ExerciseEntry[];
  measurements: MeasurementEntry[];
  routines: Routine[];
  /** Exercises the person bookmarked (library ids). */
  savedExerciseIds: string[];
  toggleSavedExercise: (id: string) => void;
  /** Exercises the person made themselves (reusable). */
  customExercises: CustomExercise[];
  saveCustomExercise: (e: Omit<CustomExercise, 'id' | 'createdAt'>) => CustomExercise;
  /** Finished live workouts (history, personal records). */
  workoutLogs: WorkoutLog[];
  removeWorkoutLog: (id: string) => void;
  /** Correct a finished workout; its activity lines follow. */
  updateWorkoutLog: (id: string, patch: Partial<Pick<WorkoutLog, 'name' | 'date' | 'minutes' | 'exercises' | 'note'>>) => void;
  /** The workout in progress (kept if the app is closed). */
  activeWorkout: ActiveWorkout | null;
  setActiveWorkout: (w: ActiveWorkout | null | ((w: ActiveWorkout) => ActiveWorkout)) => void;
  finishWorkout: () => WorkoutLog | null;
  saveRoutine: (r: Omit<Routine, 'id' | 'createdAt'> & { id?: string }) => void;
  removeRoutine: (id: string) => void;
  addMeasurement: (m: Omit<MeasurementEntry, 'id' | 'createdAt'>) => void;
  removeMeasurement: (id: string) => void;
  addExercise: (e: Omit<ExerciseEntry, 'id'>) => void;
  removeExercise: (id: string) => void;
  /** Corrections replace the old numbers (never add to them). */
  updateExercise: (id: string, patch: Partial<Omit<ExerciseEntry, 'id'>>) => void;
  progressPhotos: ProgressPhoto[];
  logWeight: (kg: number, date?: string, note?: string) => void;
  removeWeight: (date: string) => void;
  addProgressPhoto: (p: Omit<ProgressPhoto, 'id'>) => void;
  removeProgressPhoto: (id: string) => void;
  savedPlans: SavedPlan[];
  /** The latest AI workout guide the person kept. */
  workoutPlan: { plan: WorkoutPlan; createdAt: number; id?: string } | null;
  setWorkoutPlan: (plan: WorkoutPlan | null) => void;
  savedRecipes: { id: string; recipe: Recipe; createdAt: number }[];
  /** Library recipes the person saved (synced to every device). */
  savedCooks: CookSave[];
  toggleSavedCook: (c: Omit<CookSave, 'createdAt'>) => void;
  /** The person's own recipe collections. */
  recipeCollections: RecipeCollection[];
  foodGroups: FoodGroup[];
  saveFoodGroup: (g: Pick<FoodGroup, 'name' | 'foodIds'> & { id?: string }) => FoodGroup;
  removeFoodGroup: (id: string) => void;
  saveRecipeCollection: (c: Omit<RecipeCollection, 'createdAt' | 'updatedAt' | 'id'> & { id?: string }) => RecipeCollection;
  removeRecipeCollection: (id: string) => void;
  /** Workouts put on a day (any workout: library, own routine, AI guide day). */
  scheduledWorkouts: ScheduledWorkout[];
  scheduleWorkout: (w: Omit<ScheduledWorkout, 'id' | 'createdAt'> & { id?: string }) => void;
  removeScheduledWorkout: (id: string) => void;
  /** Saved shopping lists (active and history) and what's at home. Never part of the food diary. */
  groceryLists: import('@/lib/grocery').GroceryList[];
  pantry: import('@/lib/grocery').PantryItem[];
  saveGroceryList: (l: import('@/lib/grocery').GroceryList) => void;
  removeGroceryList: (id: string) => void;
  setPantry: (p: import('@/lib/grocery').PantryItem[]) => void;
  /** Every coach conversation (synced to the account, free or paid). */
  coachChats: { id: string; title: string; at: number; updatedAt: number; msgs: { role: string; content: string; thumb?: string }[] }[];
  saveRecipe: (recipe: Recipe) => string;
  removeRecipe: (id: string) => void;
  /** Another copy of a saved meal, under a new name. */
  copySavedMeal: (id: string, name: string) => void;
  /** Take a kept reply or review out for good (on every phone). */
  removeCoachSaved: (id: string) => void;
  saveMeal: (name: string, entries: LogEntry[], plate?: SavedMeal['plate']) => SavedMeal;
  updateSavedMeal: (id: string, patch: Pick<SavedMeal, 'name' | 'items'>) => void;
  removeSavedMeal: (id: string) => void;
  savePlan: (p: Omit<SavedPlan, 'id' | 'createdAt'>) => SavedPlan;
  removeSavedPlan: (id: string) => void;
  /** Change a saved plan (or one `day` of it). How it was before is kept under Earlier versions. */
  updateSavedPlan: (id: string, plan: import('@/lib/plan').DayPlan, o?: { day?: number; ai?: boolean }) => void;
  /** Rename, set dates, or put an earlier version back. */
  patchSavedPlan: (id: string, patch: Partial<Pick<SavedPlan, 'title' | 'plan' | 'days' | 'startDate' | 'endDate' | 'versions'>>) => void;
  setPlanStatus: (id: string, status: PlanStatus, dates?: { startDate?: string; endDate?: string; inPlanner?: boolean }) => void;
  /** Every workout programme kept. `workoutPlan` is the one in use. */
  workoutPlans: SavedWorkout[];
  saveWorkoutPlan: (plan: WorkoutPlan, o?: { title?: string; status?: PlanStatus }) => SavedWorkout;
  updateWorkoutPlan: (id: string, plan: WorkoutPlan, o?: { ai?: boolean }) => void;
  patchWorkoutPlan: (id: string, patch: Partial<Pick<SavedWorkout, 'title' | 'startDate' | 'endDate'>>) => void;
  setWorkoutStatus: (id: string, status: PlanStatus, dates?: { startDate?: string; endDate?: string; inPlanner?: boolean }) => void;
  removeWorkoutPlan: (id: string) => void;
  /** Swap the plan's uneaten meals in the planner for these. Returns how many meals it holds now. */
  placePlanMeals: (planId: string, rows: { date: string; meal: Meal; food: Food; grams: number }[]) => number;
  placePlanWorkouts: (p: SavedWorkout, rows: { date: string; day: number }[]) => number;
  /** Habit, drinking and mobility routines made with Coach. */
  wellnessPlans: WellnessPlan[];
  saveWellness: (p: Omit<WellnessPlan, 'id' | 'createdAt'> & { id?: string }) => WellnessPlan;
  setWellnessStatus: (id: string, status: PlanStatus) => void;
  removeWellness: (id: string) => void;
  /** Signed Premium pass from the server (Paystack subscription). */
  premium: { token: string; exp: number; email: string; plan: string; tier?: 'plus' | 'pro'; scanLimit?: number } | null;
  /** When user data last changed (epoch ms); used to decide which copy wins in cloud sync. */
  lastModified?: number;
  /** Account whose data is on this device (so one person's log never syncs into another's account). */
  ownerId?: string;
  setPremium: (p: State['premium']) => void;
  /** Free Plus time from the server (trial or invite rewards); the server stays the authority. */
  perks: { until: number; freePro: boolean; trialUsed: boolean; referrals: number; maxReferrals: number; referralDays: number } | null;
  setPerks: (p: State['perks']) => void;
  /**
   * The plan the server says this account has (admins and free Plus time count as Plus). Lets a
   * paid plan bought on another phone, or the owner's account, unlock features here too.
   */
  serverTier: 'free' | 'plus' | 'pro' | null;
  setServerTier: (t: State['serverTier']) => void;
  /** Water drunk, in ml, by day (YYYY-MM-DD). */
  water: Record<string, number>;
  /** Sleep by day woken up (YYYY-MM-DD). */
  sleep: Record<string, SleepEntry>;
  /** The person's own notes, by day ("2026-01-31") or meal of a day ("2026-01-31|lunch"). An emptied note stays as '' so other devices drop it too. */
  dayNotes: Record<string, DayNote>;
  setDayNote: (key: string, text: string) => void;
  /** Feed posts kept to read again (ids only; the posts stay on the server). */
  savedPosts: { id: string; createdAt: number }[];
  /** Wellness Library guides kept to read again. */
  savedGuides: { id: string; createdAt: number }[];
  /** Wellness Library: guides opened lately, newest first. */
  recentGuides: { id: string; createdAt: number }[];
  /** Wellness routines finished: id is `<guide>:<day>`. */
  routineDays: { id: string; createdAt: number }[];
  /** Ready-made workouts marked with a heart, newest first. */
  favWorkouts: FavWorkout[];
  /** Adds or removes the heart; returns whether it is now a favourite. */
  toggleFavWorkout: (w: Omit<FavWorkout, 'createdAt'>) => boolean;
  addNap: (date: string, minutes: number, start?: string) => void;
  removeNap: (date: string, id: string) => void;
  toggleSavedPost: (id: string) => boolean;
  toggleSavedGuide: (id: string) => boolean;
  sawGuide: (id: string) => void;
  /** Marks a wellness routine finished, or not, on a day. */
  setRoutineDone: (id: string, day: string, done: boolean) => void;
  logSleep: (date: string, hours: number | null, quality?: SleepEntry['quality'], times?: { bed?: string; wake?: string }, source?: SleepEntry['source']) => void;
  addWater: (date: string, ml: number, part?: DayPart) => void;
  /** Each drink logged, by day, so people can see and undo what they added and when. */
  waterLog: Record<string, WaterDrink[]>;
  /** Steps, walking distance and (when known, e.g. from a watch) active calories, by day. */
  steps: Record<string, StepDay>;
  /** Fasts: start/end times (ms) and the goal in hours. The one with no end is running. */
  fasts: Fast[];
  startFast: (goalH: number, start?: number) => void;
  endFast: (end?: number) => void;
  removeFast: (id: string) => void;
  setSteps: (date: string, day: Omit<StepDay, 'updatedAt'> | null) => void;
  removeDrink: (date: string, id: string) => void;
  /** Deleted items (id, or "w:<date>" for weigh-ins) → when, so a sync never brings them back. */
  deleted: Record<string, number>;
  /** Put back an entry that was just deleted (undo). */
  restoreEntry: (e: LogEntry) => void;
  /** What this person picked for a name the AI gave ("jollof rice" → food id), so the next scan puts it first. */
  picks: Record<string, string>;
  rememberPick: (key: string, foodId: string) => void;

  saveProfile: (p: Profile) => void;
  updateSettings: (s: Partial<Settings>) => void;
  addEntry: (e: { date: string; meal: Meal; food: Food; grams: number; photoId?: string; note?: string; planned?: boolean; time?: string; plate?: LogEntry['plate']; measure?: LogEntry['measure']; fromPlan?: string }) => LogEntry;
  updateEntry: (id: string, patch: Partial<Pick<LogEntry, 'grams' | 'meal' | 'photoId' | 'note' | 'date' | 'planned' | 'time' | 'pos' | 'plate' | 'skipped' | 'planGrams' | 'cooked' | 'measure'>>) => void;
  removeEntry: (id: string, opts?: { keepPhoto?: boolean }) => void;
  toggleFavorite: (foodId: string) => void;
  rememberFood: (food: Food) => void;
  upsertCustomFood: (f: Omit<CustomFood, 'id' | 'createdAt' | 'updatedAt' | 'source'> & { id?: string }) => CustomFood;
  archiveCustomFood: (id: string, archived: boolean) => void;
  importData: (data: unknown) => void;
  resetAll: () => void;
}

const defaultSettings: Settings = { theme: 'system', bodyUnit: 'kg', adminMode: false };

/** The programme list, and the one in use next to it. */
const shelf = (workoutPlans: SavedWorkout[]) => ({ workoutPlans, workoutPlan: inUse(workoutPlans) });

/** What a finished workout adds to the day's activity: one line per exercise (calories are an estimate). */
function activityOfLog(log: WorkoutLog, kg: number): ExerciseEntry[] {
  const share = Math.max(1, Math.round(log.minutes / Math.max(1, log.exercises.length)));
  return log.exercises.map((e) => {
    const type: ExerciseType = e.kind === 'cardio' ? (/run/i.test(e.name) ? 'run' : /walk/i.test(e.name) ? 'walk' : /cycl|bike/i.test(e.name) ? 'cycle' : /swim/i.test(e.name) ? 'swim' : 'hiit') : /yoga|stretch|pilates/i.test(e.name) ? 'yoga' : 'weights';
    const mins = e.minutes ?? share;
    const sets = e.sets.filter((x) => x.done);
    const best = sets.reduce<LiveSet | null>((b, x) => (!b || (x.weightKg ?? 0) * (x.reps ?? 0) > (b.weightKg ?? 0) * (b.reps ?? 0) ? x : b), null);
    // Library exercises carry their own MET value (Compendium 2011): kcal = MET × 3.5 × kg / 200 × minutes.
    const kcal = e.met && kg ? Math.round(metKcal(e.met, kg, mins)) : burnedKcal(type, 'medium', mins, kg);
    return { id: crypto.randomUUID(), date: log.date, type, intensity: 'medium', logId: log.id, minutes: mins, kcal, ...(e.km ? { km: e.km } : {}), ...(sets.length ? { detail: { name: e.name, sets: sets.length, ...(best?.reps ? { reps: best.reps } : {}), ...(best?.weightKg ? { weightKg: best.weightKg } : {}), ...(best?.seconds ? { seconds: best.seconds } : {}) } } : {}), note: log.name };
  });
}

export const useStore = create<State>()(
  persist(
    (set, get) => ({
      profile: null,
      settings: defaultSettings,
      entries: [],
      customFoods: [],
      goalHistory: {},
      recentFoodIds: [],
      favoriteFoodIds: [],
      remoteFoods: {},
      savedMeals: [],
      savedPlans: [],
      weights: [],
      exercises: [],
      measurements: [],
      customExercises: [],
      saveCustomExercise: (e) => {
        const dup = get().customExercises.find((x) => x.name.trim().toLowerCase() === e.name.trim().toLowerCase());
        const next: CustomExercise = { ...e, name: e.name.trim(), id: dup?.id ?? crypto.randomUUID(), createdAt: dup?.createdAt ?? Date.now(), updatedAt: Date.now() };
        set((s) => ({ customExercises: dup ? s.customExercises.map((x) => (x.id === dup.id ? next : x)) : [...s.customExercises, next] }));
        return next;
      },
      workoutLogs: [],
      // The day's activity follows the workout it came from.
      removeWorkoutLog: (id) => set((s) => {
        const gone = s.exercises.filter((x) => x.logId === id), now = Date.now();
        return { workoutLogs: s.workoutLogs.filter((x) => x.id !== id), exercises: s.exercises.filter((x) => x.logId !== id), deleted: { ...s.deleted, [id]: now, ...Object.fromEntries(gone.map((x) => [x.id, now])) } };
      }),
      updateWorkoutLog: (id, patch) => set((s) => {
        const was = s.workoutLogs.find((x) => x.id === id); if (!was) return {};
        const now = Date.now(), log: WorkoutLog = { ...was, ...patch, updatedAt: now };
        // Workouts saved before this link existed: their lines carry the workout's name on its day.
        const twins = s.workoutLogs.filter((x) => x.date === was.date && x.name === was.name).length;
        const mine = s.exercises.filter((x) => x.logId === id || (!x.logId && twins === 1 && x.date === was.date && x.note === was.name && !x.externalId));
        const ids = new Set(mine.map((x) => x.id));
        return {
          workoutLogs: s.workoutLogs.map((x) => (x.id === id ? log : x)),
          exercises: mine.length ? [...s.exercises.filter((x) => !ids.has(x.id)), ...activityOfLog(log, s.profile?.bodyWeightKg ?? 0)] : s.exercises,
          deleted: { ...s.deleted, ...Object.fromEntries([...ids].map((x) => [x, now])) },
        };
      }),
      activeWorkout: null,
      setActiveWorkout: (w) => set((s) => ({ activeWorkout: typeof w === 'function' ? (s.activeWorkout ? w(s.activeWorkout) : null) : w })),
      finishWorkout: () => {
        const w = get().activeWorkout;
        if (!w) return null;
        const minutes = Math.max(1, Math.round(elapsed(w) / 60));
        const done = w.exercises.filter((e) => !e.skipped && (e.sets.some((x) => x.done) || e.minutes || e.km));
        const log: WorkoutLog = { id: crypto.randomUUID(), date: todayKey(), name: w.name, startedAt: w.startedAt, minutes, exercises: done, note: w.note, ...(w.feel ? { feel: w.feel } : {}), ...(w.planId ? { planId: w.planId, planDay: w.planDay } : {}), createdAt: Date.now() };
        const entries = activityOfLog(log, get().profile?.bodyWeightKg ?? 0);
        // A workout planned for today counts as done (matched by library workout, routine or name).
        const plan = get().scheduledWorkouts.find((x) => x.date === log.date && isWorkout(x) && isOpen(x)
          && ((w.workoutId && x.workoutId === w.workoutId) || (w.routineId && x.routineId === w.routineId) || (w.planId && x.planId === w.planId && x.planDay === w.planDay) || x.name === w.name));
        set((s) => ({
          workoutLogs: [...s.workoutLogs, log], exercises: [...s.exercises, ...entries], activeWorkout: null,
          ...(plan ? { scheduledWorkouts: s.scheduledWorkouts.map((x) => (x.id === plan.id ? { ...x, doneLogId: log.id, status: 'done' as const, updatedAt: Date.now() } : x)) } : {}),
        }));
        return log;
      },
      routines: [],
      savedExerciseIds: [],
      toggleSavedExercise: (id) => set((s) => ({ savedExerciseIds: s.savedExerciseIds.includes(id) ? s.savedExerciseIds.filter((x) => x !== id) : [id, ...s.savedExerciseIds] })),
      saveRoutine: (r) => set((s) => {
        const old = r.id ? s.routines.find((x) => x.id === r.id) : undefined;
        const next: Routine = { ...r, id: old?.id ?? crypto.randomUUID(), createdAt: old?.createdAt ?? Date.now(), updatedAt: Date.now() };
        return { routines: old ? s.routines.map((x) => (x.id === old.id ? next : x)) : [...s.routines, next] };
      }),
      removeRoutine: (id) => set((s) => ({ routines: s.routines.filter((x) => x.id !== id), deleted: { ...s.deleted, [id]: Date.now() } })),
      progressPhotos: [],
      premium: null,
      perks: null,
      serverTier: null,
      picks: {},
      water: {},
      sleep: {},
      dayNotes: {},
      savedPosts: [],
      savedGuides: [],
      recentGuides: [],
      routineDays: [],
      favWorkouts: [],
      waterLog: {},
      steps: {},
      fasts: [],
      deleted: {},

      addMeasurement: (m) => set((s) => ({ measurements: [...s.measurements, { ...m, id: crypto.randomUUID(), createdAt: Date.now() }] })),
      removeMeasurement: (id) => set((s) => ({ measurements: s.measurements.filter((x) => x.id !== id), deleted: { ...s.deleted, [id]: Date.now() } })),
      addExercise: (e) => set((s) => {
        // Imported activities (health apps) carry the source's id: never add the same one twice.
        if (e.externalId && s.exercises.some((x) => x.externalId === e.externalId)) return {};
        if ((e as ExerciseEntry).id) return { exercises: [...s.exercises, e as ExerciseEntry] };
        return { exercises: [...s.exercises, { source: 'manual' as const, ...e, id: crypto.randomUUID() }] };
      }),
      startFast: (goalH, start) => set((s) => (s.fasts?.some((f) => !f.end) ? {} : { fasts: [...(s.fasts ?? []), { id: crypto.randomUUID(), start: start ?? Date.now(), goalH }] })),
      endFast: (end) => set((s) => ({ fasts: (s.fasts ?? []).map((f) => (f.end ? f : { ...f, end: Math.max(f.start + 60_000, end ?? Date.now()) })) })),
      removeFast: (id) => set((s) => ({ fasts: (s.fasts ?? []).filter((f) => f.id !== id), deleted: { ...s.deleted, [id]: Date.now() } })),
      setSteps: (date, day) => set((s) => {
        const next = { ...(s.steps ?? {}) };
        if (!day) delete next[date]; else next[date] = { ...day, updatedAt: Date.now() };
        return { steps: next };
      }),
      updateExercise: (id, patch) => set((s) => ({ exercises: s.exercises.map((x) => (x.id === id ? { ...x, ...patch, updatedAt: Date.now() } : x)) })),
      removeExercise: (id) => set((s) => ({ exercises: s.exercises.filter((x) => x.id !== id), deleted: { ...s.deleted, [id]: Date.now() } })),

      logWeight: (kg, date = todayKey(), note) =>
        set((s) => {
          const keep = note ?? s.weights.find((w) => w.date === date)?.note;
          const weights = [...s.weights.filter((w) => w.date !== date), { date, kg: Math.round(kg * 10) / 10, ...(keep ? { note: keep } : {}) }].sort((a, b) => a.date.localeCompare(b.date));
          const latest = weights[weights.length - 1];
          // The newest weigh-in becomes the profile weight (targets follow it).
          const profile = s.profile && latest ? { ...s.profile, bodyWeightKg: latest.kg } : s.profile;
          return { weights, profile, goalHistory: profile ? { ...s.goalHistory, [todayKey()]: dailyGoal(profile) } : s.goalHistory };
        }),
      removeWeight: (date) => set((s) => ({ weights: s.weights.filter((w) => w.date !== date), deleted: { ...s.deleted, [`w:${date}`]: Date.now() } })),
      addProgressPhoto: (p) => set((s) => ({ progressPhotos: [...s.progressPhotos, { ...p, id: crypto.randomUUID() }].sort((a, b) => a.date.localeCompare(b.date)) })),
      removeProgressPhoto: (id) => set((s) => {
        const ph = s.progressPhotos.find((x) => x.id === id);
        if (ph) void deletePhoto(ph.photoId);
        return { progressPhotos: s.progressPhotos.filter((x) => x.id !== id) };
      }),

      copySavedMeal: (id, name) => set((s) => { const m = s.savedMeals.find((x) => x.id === id); return m ? { savedMeals: [{ ...m, id: crypto.randomUUID(), name, createdAt: Date.now(), updatedAt: undefined }, ...s.savedMeals] } : {}; }),
      removeCoachSaved: (id) => set((s) => ({ settings: { ...s.settings, coachSaved: (s.settings.coachSaved ?? []).filter((x) => x.id !== id) }, deleted: { ...s.deleted, [id]: Date.now() } })),
      saveMeal: (name, list, plate) => {
        const meal: SavedMeal = { id: crypto.randomUUID(), name: name.trim() || 'My meal', createdAt: Date.now(), items: list.map((e) => ({ foodId: e.foodId, food: e.food, grams: e.grams, ...(e.plate?.unit && { unit: e.plate.unit }) })), ...(plate && { plate }) };
        set((s) => ({ savedMeals: [meal, ...s.savedMeals].slice(0, 1000) }));
        return meal;
      },
      updateSavedMeal: (id, patch) => set((s) => ({ savedMeals: s.savedMeals.map((m) => (m.id === id ? { ...m, ...patch, updatedAt: Date.now() } : m)) })),
      removeSavedMeal: (id) => set((s) => ({ savedMeals: s.savedMeals.filter((m) => m.id !== id), deleted: { ...s.deleted, [id]: Date.now() } })),
      savePlan: (p) => {
        const plan: SavedPlan = { ...p, id: crypto.randomUUID(), createdAt: Date.now() };
        set((s) => ({ savedPlans: [plan, ...s.savedPlans].slice(0, 1000) }));
        return plan;
      },
      updateSavedPlan: (id, plan, o = {}) => set((s) => ({ savedPlans: s.savedPlans.map((p) => {
        if (p.id !== id) return p;
        const now = Date.now(), days = p.days && p.days.map((d, i) => (i === (o.day ?? 0) ? plan : d));
        // The name follows the plan until the person gives it their own.
        const title = !days && p.title === p.plan.title ? plan.title || p.title : p.title;
        return { ...p, plan: days ? days[0] : plan, ...(days && { days }), title, updatedAt: now, versions: keepVersion(p.versions, { at: now, title: p.title, plan: p.plan, ...(p.days && { days: p.days }) }, o.ai) };
      }) })),
      patchSavedPlan: (id, patch) => set((s) => ({ savedPlans: s.savedPlans.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p)) })),
      setPlanStatus: (id, status, dates) => set((s) => ({ savedPlans: withStatus(s.savedPlans, id, status, dates) })),
      removeSavedPlan: (id) => set((s) => ({ savedPlans: s.savedPlans.filter((m) => m.id !== id), deleted: { ...s.deleted, [id]: Date.now() } })),
      workoutPlan: null,
      setWorkoutPlan: (plan) => {
        if (plan) { get().saveWorkoutPlan(plan, { status: 'active' }); return; }
        const id = get().workoutPlan?.id; if (id) get().setWorkoutStatus(id, 'saved'); else set({ workoutPlan: null });
      },
      placePlanMeals: (planId, rows) => {
        const today = todayKey(), kept = get().entries.filter((e) => !(e.fromPlan === planId && e.planned && !e.cooked && !e.skipped && e.date >= today));
        const had = new Set(kept.filter((e) => e.fromPlan === planId).map((e) => `${e.date}:${e.meal}`)), now = Date.now();
        const added: LogEntry[] = rows.filter((r) => !had.has(`${r.date}:${r.meal}`)).map((r) => ({
          id: crypto.randomUUID(), date: r.date, loggedAt: now, meal: r.meal, fromPlan: planId, foodId: r.food.id, grams: safeGrams(r.grams), planned: true,
          food: { name: r.food.name, state: r.food.state, per100: { ...r.food.per100 }, source: r.food.source, fdcId: r.food.fdcId, ref: r.food.ref, sourceNote: r.food.sourceNote },
        }));
        const stay = new Set(kept.map((e) => e.id));
        set((s) => ({ entries: [...kept, ...added], deleted: { ...s.deleted, ...Object.fromEntries(s.entries.filter((e) => !stay.has(e.id)).map((e) => [e.id, now])) } }));
        return new Set(added.map((e) => `${e.date}:${e.meal}`)).size;
      },
      placePlanWorkouts: (p, rows) => {
        const today = todayKey(), now = Date.now(), gone = get().scheduledWorkouts.filter((w) => w.planId === p.id && isOpen(w) && w.date >= today);
        const out = new Set(gone.map((w) => w.id)), kept = get().scheduledWorkouts.filter((w) => !out.has(w.id));
        const had = new Set(kept.filter((w) => w.planId === p.id).map((w) => `${w.date}:${w.planDay}`));
        const added = rows.filter((r) => !had.has(`${r.date}:${r.day}`)).map(({ date, day }) => {
          const d = p.plan.days[day];
          return { id: crypto.randomUUID(), date, name: d.name, minutes: d.minutes, activity: 'weights' as const, planId: p.id, planDay: day, createdAt: now, updatedAt: now,
            exercises: d.exercises.map((e) => ({ name: e.name, sets: e.sets || 3, ...(parseInt(String(e.reps), 10) ? { reps: parseInt(String(e.reps), 10) } : {}), ...(e.restSeconds ? { rest: e.restSeconds } : {}) })) };
        });
        set((s) => ({ scheduledWorkouts: [...kept, ...added], deleted: { ...s.deleted, ...Object.fromEntries([...out].map((id) => [id, now])) } }));
        return added.length;
      },
      wellnessPlans: [],
      saveWellness: (p) => {
        const now = Date.now(), old = get().wellnessPlans.find((x) => x.id === p.id);
        const next: WellnessPlan = { ...old, ...p, id: old?.id ?? crypto.randomUUID(), createdAt: old?.createdAt ?? now, updatedAt: now };
        set((s) => ({ wellnessPlans: old ? s.wellnessPlans.map((x) => (x.id === old.id ? next : x)) : [next, ...s.wellnessPlans].slice(0, 300) }));
        return next;
      },
      setWellnessStatus: (id, status) => set((s) => ({ wellnessPlans: withStatus(s.wellnessPlans, id, status, {}, Date.now(), false) })),
      removeWellness: (id) => set((s) => ({ wellnessPlans: s.wellnessPlans.filter((x) => x.id !== id), deleted: { ...s.deleted, [id]: Date.now() } })),
      workoutPlans: [],
      saveWorkoutPlan: (plan, o = {}) => {
        const now = Date.now(), made: SavedWorkout = { id: crypto.randomUUID(), title: o.title || plan.title || 'Workout plan', createdAt: now, updatedAt: now, plan, status: 'saved', statusAt: now };
        set((s) => shelf(withStatus([made, ...s.workoutPlans].slice(0, 300), made.id, o.status ?? 'saved', {}, now)));
        return made;
      },
      updateWorkoutPlan: (id, plan, o = {}) => set((s) => shelf(s.workoutPlans.map((p) => {
        if (p.id !== id) return p;
        const now = Date.now();
        return { ...p, plan, title: p.title === p.plan.title ? plan.title || p.title : p.title, updatedAt: now, versions: keepVersion(p.versions, { at: now, title: p.title, plan: p.plan }, o.ai) };
      }))),
      patchWorkoutPlan: (id, patch) => set((s) => shelf(s.workoutPlans.map((p) => (p.id === id ? { ...p, ...patch, updatedAt: Date.now() } : p)))),
      setWorkoutStatus: (id, status, dates) => set((s) => shelf(withStatus(s.workoutPlans, id, status, dates))),
      // Workouts already done are a separate history and stay.
      removeWorkoutPlan: (id) => set((s) => ({ ...shelf(s.workoutPlans.filter((p) => p.id !== id)), deleted: { ...s.deleted, [id]: Date.now() } })),
      savedRecipes: [],
      savedCooks: [],
      toggleSavedCook: (c) => set((s) => (s.savedCooks.some((x) => x.id === c.id)
        ? { savedCooks: s.savedCooks.filter((x) => x.id !== c.id), deleted: { ...s.deleted, [c.id]: Date.now() } }
        : { savedCooks: [{ ...c, createdAt: Date.now() }, ...s.savedCooks].slice(0, 2000) })),
      recipeCollections: [],
      saveRecipeCollection: (c) => {
        const old = c.id ? get().recipeCollections.find((x) => x.id === c.id) : undefined;
        const next: RecipeCollection = { ...c, name: c.name.trim().slice(0, 40) || 'My collection', recipeIds: [...new Set(c.recipeIds)].slice(0, 500), id: old?.id ?? crypto.randomUUID(), createdAt: old?.createdAt ?? Date.now(), updatedAt: Date.now() };
        set((s) => ({ recipeCollections: old ? s.recipeCollections.map((x) => (x.id === old.id ? next : x)) : [...s.recipeCollections, next] }));
        return next;
      },
      removeRecipeCollection: (id) => set((s) => ({ recipeCollections: s.recipeCollections.filter((x) => x.id !== id), deleted: { ...s.deleted, [id]: Date.now() } })),
      foodGroups: [],
      saveFoodGroup: (g) => {
        const old = g.id ? get().foodGroups.find((x) => x.id === g.id) : undefined;
        const next: FoodGroup = { name: g.name.trim().slice(0, 40) || 'My category', foodIds: [...new Set(g.foodIds)].slice(0, 500), id: old?.id ?? crypto.randomUUID(), createdAt: old?.createdAt ?? Date.now(), updatedAt: Date.now() };
        set((s) => ({ foodGroups: old ? s.foodGroups.map((x) => (x.id === old.id ? next : x)) : [...s.foodGroups, next] }));
        return next;
      },
      removeFoodGroup: (id) => set((s) => ({ foodGroups: s.foodGroups.filter((x) => x.id !== id), deleted: { ...s.deleted, [id]: Date.now() } })),
      scheduledWorkouts: [],
      scheduleWorkout: (w) => set((s) => {
        const old = w.id ? s.scheduledWorkouts.find((x) => x.id === w.id) : undefined;
        const next: ScheduledWorkout = { ...old, ...w, id: old?.id ?? crypto.randomUUID(), createdAt: old?.createdAt ?? Date.now(), updatedAt: Date.now() };
        return { scheduledWorkouts: old ? s.scheduledWorkouts.map((x) => (x.id === old.id ? next : x)) : [...s.scheduledWorkouts, next] };
      }),
      removeScheduledWorkout: (id) => set((s) => ({ scheduledWorkouts: s.scheduledWorkouts.filter((x) => x.id !== id), deleted: { ...s.deleted, [id]: Date.now() } })),
      coachChats: [],
      groceryLists: [],
      pantry: [],
      saveGroceryList: (l) => set((s) => ({ groceryLists: [{ ...l, updatedAt: Date.now() }, ...s.groceryLists.filter((x) => x.id !== l.id)].slice(0, 200) })),
      removeGroceryList: (id) => set((s) => ({ groceryLists: s.groceryLists.filter((x) => x.id !== id), deleted: { ...s.deleted, [id]: Date.now() } })),
      setPantry: (pantry) => set({ pantry }),
      saveRecipe: (recipe) => {
        const id = crypto.randomUUID();
        set((s) => ({ savedRecipes: [{ id, recipe, createdAt: Date.now() }, ...s.savedRecipes].slice(0, 1000) }));
        return id;
      },
      removeRecipe: (id) => set((s) => ({ savedRecipes: s.savedRecipes.filter((r) => r.id !== id), deleted: { ...s.deleted, [id]: Date.now() } })),

      setPremium: (premium) => set({ premium }),
      setPerks: (perks) => set({ perks }),
      setServerTier: (serverTier) => set({ serverTier }),
      restoreEntry: (e) => set((s) => {
        fromTrash(e.id);
        const { [e.id]: _gone, ...deleted } = s.deleted ?? {};
        void _gone;
        return { entries: [...s.entries.filter((x) => x.id !== e.id), { ...e, updatedAt: Date.now() }], deleted };
      }),
      setDayNote: (key, text) => set((s) => {
        const t = text.trim().slice(0, 1000);
        if (t === (s.dayNotes?.[key]?.text ?? '')) return {};
        return { dayNotes: { ...(s.dayNotes ?? {}), [key]: { text: t, updatedAt: Date.now() } } };
      }),
      toggleSavedPost: (id) => {
        const on = !(get().savedPosts ?? []).some((p) => p.id === id);
        set((s) => {
          const rest = (s.savedPosts ?? []).filter((p) => p.id !== id);
          return on ? { savedPosts: [{ id, createdAt: Date.now() }, ...rest] } : { savedPosts: rest, deleted: { ...s.deleted, [id]: Date.now() } };
        });
        return on;
      },
      toggleSavedGuide: (id) => {
        const on = !(get().savedGuides ?? []).some((p) => p.id === id);
        set((s) => {
          const rest = (s.savedGuides ?? []).filter((p) => p.id !== id);
          return on ? { savedGuides: [{ id, createdAt: Date.now() }, ...rest] } : { savedGuides: rest, deleted: { ...s.deleted, [id]: Date.now() } };
        });
        return on;
      },
      sawGuide: (id) => set((s) => ({ recentGuides: [{ id, createdAt: Date.now() }, ...(s.recentGuides ?? []).filter((x) => x.id !== id)].slice(0, 20) })),
      setRoutineDone: (id, day, done) => set((s) => {
        const key = `${id}:${day}`, rest = (s.routineDays ?? []).filter((x) => x.id !== key), had = rest.length !== (s.routineDays ?? []).length;
        if (had === done) return s;
        return done ? { routineDays: [{ id: key, createdAt: Date.now() }, ...rest].slice(0, 600) } : { routineDays: rest, deleted: { ...s.deleted, [key]: Date.now() } };
      }),
      toggleFavWorkout: (w) => {
        const on = !(get().favWorkouts ?? []).some((x) => x.id === w.id);
        set((s) => {
          const rest = (s.favWorkouts ?? []).filter((x) => x.id !== w.id);
          return on ? { favWorkouts: [{ ...w, createdAt: Date.now() }, ...rest] } : { favWorkouts: rest, deleted: { ...s.deleted, [w.id]: Date.now() } };
        });
        return on;
      },
      logSleep: (date, hours, quality, times, source = 'typed') => set((s) => {
        const old = s.sleep?.[date];
        const naps = old?.naps?.length ? { naps: old.naps } : {};
        // A removed night stays as 0 hours, so another device doesn't bring it back.
        const night: SleepEntry = hours == null ? { hours: 0, source, updatedAt: Date.now() }
          : { hours: Math.max(0, Math.min(16, Math.round(hours * 12) / 12)), source, ...(quality ? { quality } : old?.quality ? { quality: old.quality } : {}), ...(times?.bed && times?.wake ? { bed: times.bed, wake: times.wake } : {}), updatedAt: Date.now() };
        return { sleep: { ...(s.sleep ?? {}), [date]: { ...night, ...naps } } };
      }),
      addNap: (date, minutes, start) => set((s) => {
        const old = s.sleep?.[date];
        const nap = { id: crypto.randomUUID(), minutes: Math.max(1, Math.min(360, Math.round(minutes))), ...(start ? { start } : {}) };
        return { sleep: { ...(s.sleep ?? {}), [date]: { ...(old ?? { hours: 0 }), naps: [...(old?.naps ?? []), nap], updatedAt: Date.now() } } };
      }),
      removeNap: (date, id) => set((s) => {
        const old = s.sleep?.[date];
        if (!old) return {};
        return { sleep: { ...s.sleep, [date]: { ...old, naps: (old.naps ?? []).filter((n) => n.id !== id), updatedAt: Date.now() } }, deleted: { ...s.deleted, [id]: Date.now() } };
      }),
      addWater: (date, ml, part) => set((s) => {
        const total = Math.max(0, Math.min(10000, (s.water?.[date] ?? 0) + ml));
        const log = s.waterLog?.[date] ?? [];
        const nextLog = ml > 0
          ? [...log, { id: crypto.randomUUID(), ml, part: part ?? dayPartNow(), at: Date.now() }]
          : log.slice(0, Math.max(0, log.length - 1));
        return { water: { ...(s.water ?? {}), [date]: total }, waterLog: { ...(s.waterLog ?? {}), [date]: nextLog } };
      }),
      removeDrink: (date, id) => set((s) => {
        const log = s.waterLog?.[date] ?? [];
        const d = log.find((x) => x.id === id);
        if (!d) return {};
        return { water: { ...(s.water ?? {}), [date]: Math.max(0, (s.water?.[date] ?? 0) - d.ml) }, waterLog: { ...(s.waterLog ?? {}), [date]: log.filter((x) => x.id !== id) } };
      }),
      rememberPick: (key, foodId) => set((s) => {
        if (!key || s.picks?.[key] === foodId) return {};
        const next = { ...(s.picks ?? {}), [key]: foodId };
        const keys = Object.keys(next);
        if (keys.length > 300) delete next[keys[0]];
        return { picks: next };
      }),

      saveProfile: (p) =>
        set((s) => ({ profile: p, goalHistory: { ...s.goalHistory, [todayKey()]: dailyGoal(p) } })),

      updateSettings: (patch) => set((s) => ({ settings: { ...s.settings, ...patch, updatedAt: Date.now() } })),

      // A day still to come can't have been eaten yet: food put there is a plan unless the caller says otherwise.
      addEntry: ({ date, meal, food, grams, photoId, note, planned = date > todayKey(), time, plate, measure, fromPlan }) => {
        const entry: LogEntry = {
          id: crypto.randomUUID(),
          date,
          loggedAt: Date.now(),
          meal,
          ...(time ? { time } : {}),
          ...(fromPlan ? { fromPlan } : {}),
          foodId: food.id,
          food: {
            name: food.name,
            state: food.state,
            per100: { ...food.per100 },
            source: food.source,
            fdcId: food.fdcId,
            ref: food.ref,
            sourceNote: food.sourceNote,
          },
          grams: safeGrams(grams),
          photoId,
          note,
          ...(planned && { planned: true }),
          ...(plate && { plate }),
          ...(measure && { measure }),
        };
        set((s) => ({
          entries: [...s.entries, entry],
          // Oil, salt and spices inside a plate aren't foods to offer again.
          recentFoodIds: plate && grams < 20 ? s.recentFoodIds : [food.id, ...s.recentFoodIds.filter((id) => id !== food.id)].slice(0, 24),
          remoteFoods: isRemote(food) ? { ...s.remoteFoods, [food.id]: food } : s.remoteFoods,
        }));
        return entry;
      },

      updateEntry: (id, patch) =>
        set((s) => {
          const old = s.entries.find((e) => e.id === id);
          if (old?.photoId && 'photoId' in patch && patch.photoId !== old.photoId) void deletePhoto(old.photoId);
          return { entries: s.entries.map((e) => (e.id === id ? { ...e, ...patch, ...(patch.grams != null && { grams: safeGrams(patch.grams) }), updatedAt: Date.now() } : e)) };
        }),

      removeEntry: (id, opts) =>
        set((s) => {
          const e = s.entries.find((x) => x.id === id);
          if (e?.photoId && !opts?.keepPhoto) void deletePhoto(e.photoId);
          // A deliberate delete (photo kept) can be restored from Recently deleted; an Undo of an add isn't kept.
          if (e && opts?.keepPhoto) toTrash(e);
          return { entries: s.entries.filter((x) => x.id !== id), deleted: { ...s.deleted, [id]: Date.now() } };
        }),

      rememberFood: (food) => set((s) => (isRemote(food) ? { remoteFoods: { ...s.remoteFoods, [food.id]: food } } : {})),

      toggleFavorite: (foodId) =>
        set((s) => ({
          favoriteFoodIds: s.favoriteFoodIds.includes(foodId)
            ? s.favoriteFoodIds.filter((x) => x !== foodId)
            : [foodId, ...s.favoriteFoodIds],
        })),

      upsertCustomFood: (input) => {
        const now = Date.now();
        const existing = input.id ? get().customFoods.find((f) => f.id === input.id) : undefined;
        const food: CustomFood = {
          ...input,
          id: existing?.id ?? `custom:${crypto.randomUUID()}`,
          source: 'custom',
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
          // Correction history: keep the old numbers whenever they change.
          ...(existing && JSON.stringify(existing.per100) !== JSON.stringify(input.per100)
            ? { changes: [{ at: existing.updatedAt, per100: existing.per100, portions: existing.portions }, ...(existing.changes ?? [])].slice(0, 10) }
            : existing?.changes ? { changes: existing.changes } : {}),
        };
        set((s) => ({
          customFoods: existing ? s.customFoods.map((f) => (f.id === food.id ? food : f)) : [food, ...s.customFoods],
        }));
        return food;
      },

      archiveCustomFood: (id, archived) =>
        set((s) => ({ customFoods: s.customFoods.map((f) => (f.id === id ? { ...f, archived, updatedAt: Date.now() } : f)) })),

      importData: (data) => {
        const d = data as Partial<State> & { app?: string };
        if (d?.app !== 'protein-app' || !Array.isArray(d.entries)) throw new Error('This file is not a Protein backup.');
        set({
          profile: d.profile ?? null,
          settings: { ...defaultSettings, ...d.settings },
          entries: d.entries,
          customFoods: d.customFoods ?? [],
          goalHistory: d.goalHistory ?? {},
          recentFoodIds: d.recentFoodIds ?? [],
          favoriteFoodIds: d.favoriteFoodIds ?? [],
          remoteFoods: d.remoteFoods ?? {},
          savedMeals: d.savedMeals ?? [],
          savedPlans: d.savedPlans ?? [],
          ...shelf(fileWorkout((d as { workoutPlans?: SavedWorkout[] }).workoutPlans, d.workoutPlan, (d as { deleted?: Record<string, number> }).deleted, d.settings?.coachCreations?.['workout-plan']?.name)),
          wellnessPlans: (d as { wellnessPlans?: WellnessPlan[] }).wellnessPlans ?? [],
          savedRecipes: d.savedRecipes ?? [],
          savedCooks: (d as { savedCooks?: CookSave[] }).savedCooks ?? [],
          recipeCollections: (d as { recipeCollections?: RecipeCollection[] }).recipeCollections ?? [],
          foodGroups: (d as { foodGroups?: FoodGroup[] }).foodGroups ?? [],
          scheduledWorkouts: (d as { scheduledWorkouts?: ScheduledWorkout[] }).scheduledWorkouts ?? [],
          groceryLists: (d as { groceryLists?: State['groceryLists'] }).groceryLists ?? [],
          pantry: (d as { pantry?: State['pantry'] }).pantry ?? [],
          coachChats: (d as { coachChats?: State['coachChats'] }).coachChats ?? [],
          weights: d.weights ?? [],
          exercises: d.exercises ?? [],
          measurements: (d as { measurements?: MeasurementEntry[] }).measurements ?? [],
          routines: (d as { routines?: Routine[] }).routines ?? [],
          savedExerciseIds: (d as { savedExerciseIds?: string[] }).savedExerciseIds ?? [],
          customExercises: (d as { customExercises?: CustomExercise[] }).customExercises ?? [],
          workoutLogs: (d as { workoutLogs?: WorkoutLog[] }).workoutLogs ?? [],
          water: (d as { water?: Record<string, number> }).water ?? {},
          sleep: (d as { sleep?: Record<string, SleepEntry> }).sleep ?? {},
          dayNotes: (d as { dayNotes?: State['dayNotes'] }).dayNotes ?? {},
          savedPosts: (d as { savedPosts?: State['savedPosts'] }).savedPosts ?? [],
          savedGuides: (d as { savedGuides?: State['savedGuides'] }).savedGuides ?? [],
          recentGuides: (d as { recentGuides?: State['recentGuides'] }).recentGuides ?? [],
          routineDays: (d as { routineDays?: State['routineDays'] }).routineDays ?? [],
          favWorkouts: (d as { favWorkouts?: FavWorkout[] }).favWorkouts ?? [],
          waterLog: (d as { waterLog?: Record<string, WaterDrink[]> }).waterLog ?? {},
          steps: (d as { steps?: Record<string, StepDay> }).steps ?? {},
          fasts: (d as { fasts?: Fast[] }).fasts ?? [],
          deleted: (d as { deleted?: Record<string, number> }).deleted ?? {},
        });
      },

      resetAll: () =>
        set({ profile: null, settings: defaultSettings, entries: [], customFoods: [], goalHistory: {}, recentFoodIds: [], favoriteFoodIds: [], remoteFoods: {}, savedMeals: [], savedPlans: [], workoutPlan: null, workoutPlans: [], wellnessPlans: [], savedRecipes: [], savedCooks: [], recipeCollections: [], foodGroups: [], scheduledWorkouts: [], groceryLists: [], pantry: [], coachChats: [], weights: [], exercises: [], measurements: [], routines: [], savedExerciseIds: [], customExercises: [], workoutLogs: [], activeWorkout: null, progressPhotos: [], premium: null, perks: null, serverTier: null, picks: {}, water: {}, waterLog: {}, steps: {}, fasts: [], sleep: {}, dayNotes: {}, savedPosts: [], savedGuides: [], recentGuides: [], routineDays: [], favWorkouts: [], deleted: {} }),
    }),
    {
      name: 'protein-app',
      version: 2,
      storage: createJSONStorage(() => safeStorage),
      // v2: personal AI keys are no longer supported; remove any saved on this device.
      migrate: (persisted, from) => {
        const s = (persisted ?? {}) as { settings?: Record<string, unknown> };
        if (from < 2 && s.settings) delete s.settings.aiApiKey;
        return s as never;
      },
      // Data saved by an older version, or damaged, keeps everything it has; only what's missing takes its default.
      merge: (persisted, current) => {
        const p = { ...((persisted ?? {}) as Partial<State>) } as Record<string, unknown>, base = current as unknown as Record<string, unknown>;
        for (const [k, v] of Object.entries(base)) if (Array.isArray(v) ? !Array.isArray(p[k]) : p[k] == null && v != null) delete p[k];
        const old = p as Partial<State>, plans = shelf(fileWorkout(old.workoutPlans, old.workoutPlan, old.deleted, old.settings?.coachCreations?.['workout-plan']?.name));
        return { ...current, ...p, ...plans, settings: { ...current.settings, ...(p.settings as Settings | undefined) } } as State;
      },
    },
  ),
);

// The person's own bowl and plate sizes, for every screen that measures food.
setOwnMeasures(useStore.getState().settings.myMeasures);
useStore.subscribe((s, prev) => { if (s.settings.myMeasures !== prev.settings.myMeasures) setOwnMeasures(s.settings.myMeasures); });

// Stamp every change to user data, for cloud sync.
useStore.subscribe((s, prev) => {
  const changed =
    s.entries !== prev.entries || s.profile !== prev.profile || s.customFoods !== prev.customFoods ||
    s.goalHistory !== prev.goalHistory || s.favoriteFoodIds !== prev.favoriteFoodIds ||
    s.savedMeals !== prev.savedMeals || s.savedPlans !== prev.savedPlans || s.workoutPlan !== prev.workoutPlan || s.workoutPlans !== prev.workoutPlans || s.wellnessPlans !== prev.wellnessPlans || s.savedRecipes !== prev.savedRecipes || s.savedCooks !== prev.savedCooks || s.recipeCollections !== prev.recipeCollections || s.foodGroups !== prev.foodGroups || s.scheduledWorkouts !== prev.scheduledWorkouts || s.groceryLists !== prev.groceryLists || s.pantry !== prev.pantry || s.coachChats !== prev.coachChats || s.measurements !== prev.measurements || s.routines !== prev.routines || s.savedExerciseIds !== prev.savedExerciseIds || s.customExercises !== prev.customExercises || s.workoutLogs !== prev.workoutLogs || s.weights !== prev.weights || s.exercises !== prev.exercises || s.water !== prev.water || s.waterLog !== prev.waterLog || s.steps !== prev.steps || s.fasts !== prev.fasts || s.sleep !== prev.sleep || s.dayNotes !== prev.dayNotes || s.savedPosts !== prev.savedPosts || s.savedGuides !== prev.savedGuides || s.recentGuides !== prev.recentGuides || s.routineDays !== prev.routineDays || s.favWorkouts !== prev.favWorkouts || s.deleted !== prev.deleted;
  if (changed && s.lastModified === prev.lastModified) useStore.setState({ lastModified: Date.now() });
});

/** Goal that applied on a given day (falls back to the current profile goal). */
export function goalOn(date: string, goalHistory: Record<string, number>, profile: Profile | null): number {
  const keys = Object.keys(goalHistory).sort();
  let goal: number | null = null;
  for (const k of keys) if (k <= date) goal = goalHistory[k];
  if (goal == null) goal = keys.length ? goalHistory[keys[0]] : profile ? dailyGoal(profile) : 0;
  return goal;
}

// A person's own recipe gets its detailed nutrients from its ingredients.
setRecipeLookup((id) => useStore.getState().customFoods.find((f) => f.id === id)?.recipe);

export function exportData() {
  // Premium passes and personal API keys are never written to backup files.
  const { profile, settings, entries, customFoods, goalHistory, recentFoodIds, favoriteFoodIds, remoteFoods, savedMeals, savedPlans, workoutPlan, workoutPlans, wellnessPlans, savedRecipes, savedCooks, recipeCollections, foodGroups, scheduledWorkouts, groceryLists, pantry, coachChats, weights, exercises, measurements, routines, savedExerciseIds, customExercises, workoutLogs, water, waterLog, steps, fasts, sleep, dayNotes, savedPosts, savedGuides, recentGuides, routineDays, favWorkouts, deleted } = useStore.getState();
  const safeSettings = settings;
  return { app: 'protein-app', exportedAt: new Date().toISOString(), profile, settings: safeSettings, entries, customFoods, goalHistory, recentFoodIds, favoriteFoodIds, remoteFoods, savedMeals, savedPlans, workoutPlan, workoutPlans, wellnessPlans, savedRecipes, savedCooks, recipeCollections, foodGroups, scheduledWorkouts, groceryLists, pantry, coachChats, weights, exercises, measurements, routines, savedExerciseIds, customExercises, workoutLogs, water, waterLog, steps, fasts, sleep, dayNotes, savedPosts, savedGuides, recentGuides, routineDays, favWorkouts, deleted };
}

// Look-only mode (sign-up code not entered yet): saving is blocked and the code sheet opens.
{
  const WRITES = ['addEntry', 'updateEntry', 'removeEntry', 'restoreEntry', 'addExercise', 'updateExercise', 'logWeight', 'addMeasurement', 'saveMeal', 'updateSavedMeal', 'savePlan', 'updateSavedPlan', 'setPlanStatus', 'saveWorkoutPlan', 'updateWorkoutPlan', 'setWorkoutStatus', 'saveWellness', 'setWellnessStatus', 'removeWellness', 'copySavedMeal', 'removeCoachSaved', 'placePlanMeals', 'placePlanWorkouts', 'saveRecipe', 'upsertCustomFood', 'addWater', 'saveRoutine', 'saveCustomExercise', 'addProgressPhoto', 'toggleFavorite', 'setActiveWorkout', 'logSleep', 'addNap', 'toggleFavWorkout', 'removeDrink', 'setSteps', 'startFast', 'endFast', 'toggleSavedCook', 'saveRecipeCollection'] as const;
  const s = useStore.getState() as unknown as Record<string, unknown>;
  const patch: Record<string, unknown> = {};
  for (const k of WRITES) {
    const fn = s[k];
    if (typeof fn === 'function') patch[k] = (...a: unknown[]) => { guardWrite(); return (fn as (...x: unknown[]) => unknown)(...a); };
  }
  useStore.setState(patch as never);
}
