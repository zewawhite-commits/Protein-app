import type { Shelved } from './planShelf.js';

/** How a recipe is cooked, in the order of the cooking-loss table. */
export type CookMethod = 'baked' | 'grilled' | 'fried' | 'stewed' | 'boiled' | 'steamed';
/** Preparation state of a food record, as described by its source. */
export type PrepState = 'raw' | 'cooked' | 'dry' | 'na';

/** Nutrient values per 100 g edible portion. null = the source has no value. */
export interface Per100 extends Partial<Record<import('./nutrients.js').DetailKey, number | null>> {
  protein: number;
  kcal: number | null;
  fat: number | null;
  carbs: number | null;
  fiber: number | null;
  /** Extra nutrients (see lib/nutrients.ts). Optional: entries logged before v3 lack them. */
  sugar?: number | null;
  satFat?: number | null;
  cholesterol?: number | null;
  sodium?: number | null;
  potassium?: number | null;
  calcium?: number | null;
  iron?: number | null;
  magnesium?: number | null;
  zinc?: number | null;
  vitA?: number | null;
  vitC?: number | null;
  vitD?: number | null;
  vitB12?: number | null;
  folate?: number | null;
  /** Sugar added in making (pack labels, plain foods = 0); null when unknown. Part of `sugar`. */
  addedSugar?: number | null;
  vitE?: number | null;
  vitK?: number | null;
  thiamin?: number | null;
  riboflavin?: number | null;
  niacin?: number | null;
  vitB6?: number | null;
  phosphorus?: number | null;
  monoFat?: number | null;
  polyFat?: number | null;
  pantothenic?: number | null;
  biotin?: number | null;
  selenium?: number | null;
  copper?: number | null;
  manganese?: number | null;
  iodine?: number | null;
  transFat?: number | null;
  omega3?: number | null;
  omega6?: number | null;
  starch?: number | null;
}

export interface Portion {
  label: string;
  grams: number;
}

/**
 * Where a record's nutrient values come from. Values are always copied from the source,
 * never estimated: usda-sr / usda-fndds (USDA FoodData Central), fao-wafct (FAO/INFOODS
 * West African table), ng-fct (Nigeria Food Composition Table), off (Open Food Facts product label data), custom (entered with a cited source).
 */
/**
 * usda-branded / usda-foundation come live from FoodData Central through /api/foods (manufacturer label
 * data and lab analyses). Nutrient values are never AI-generated: AI only ever estimates a portion
 * weight from a photo, and that is marked on the logged entry.
 */
export type FoodSource = 'usda-sr' | 'usda-fndds' | 'usda-branded' | 'usda-foundation' | 'fao-wafct' | 'ng-fct' | 'uk-cofid' | 'au-afcd' | 'recipe' | 'off' | 'custom';

export interface Food {
  /** "usda:<fdcId>" or "custom:<uuid>" */
  id: string;
  fdcId?: number;
  /** Source-specific reference: the table's own food code, Open Food Facts barcode. */
  ref?: string;
  name: string;
  category: string;
  state: PrepState;
  per100: Per100;
  portions: Portion[];
  source: FoodSource;
  /** For custom records: where the numbers came from (label, database, lab report…). For recipes: the ingredient list. */
  sourceNote?: string;
  /** Packaged products: the brand, shown as "Jasmine rice – Sadaf". */
  brand?: string;
  /** Packaged products: ingredient list and vegan/vegetarian labels from the pack (Open Food Facts). */
  /** From the pack: ingredients, diet labels, declared allergens and "may contain" traces (Open Food Facts tags, e.g. "milk"). */
  label?: { ingredients?: string; tags?: string[]; allergens?: string[]; traces?: string[]; /** How processed it is, 1 (not) to 4 (ultra-processed). */ nova?: number };
  /** Packaged products: a photo of the front of the pack. */
  image?: string;
  /** Packaged products: the day our copy of the pack's record was taken (YYYY-MM-DD). */
  asOf?: string;
  /** Packaged products: the product database marks it as no longer made or sold. */
  gone?: boolean;
  /** Packaged products: the countries it is listed as sold in. */
  soldIn?: string[];
  /** A reviewed caveat about this food's published values. */
  checkNote?: string;
  /** When an approved correction replaced some of its numbers (ISO date). */
  corrected?: string;
  /** Other names and spellings (searchable, e.g. "egushi" for egusi soup). */
  aliases?: string[];
}

/** A homemade recipe's ingredients (snapshots, so it still works offline and can be edited later). */
export interface RecipeDef {
  /** unit/qty: how the person measured it ("1 cup", "½ banana"); grams is always what's counted. */
  ingredients: { foodId: string; name: string; grams: number; per100: Per100; unit?: string; qty?: string }[];
  cookedGrams: number;
  servings: number;
  /** How it's cooked: takes the vitamins and minerals lost in cooking off the raw ingredients. */
  cook?: CookMethod;
  /** The method, as written (imported recipes) or typed by the person. */
  steps?: string[];
  /** A short description in the person's words. */
  description?: string;
}

export interface CustomFood extends Food {
  source: 'custom';
  sourceNote: string;
  /** Set when this food is a recipe the person built from ingredients. */
  recipe?: RecipeDef;
  createdAt: number;
  updatedAt: number;
  archived?: boolean;
  /** Earlier values, newest first (up to 10), kept when the numbers are corrected. */
  changes?: { at: number; per100: Food['per100']; portions?: Food['portions'] }[];
}

/** 'other' = no meal: food added to the day without a meal (shown as "Other food"). */
export type BaseMeal = 'breakfast' | 'brunch' | 'lunch' | 'dinner' | 'snack' | 'snack2' | 'snack3' | 'extra' | 'other';
/** A meal section: one of the standard ones, or one the person added ("m-…", as many as they like). */
export type Meal = BaseMeal | `m-${string}`;

export interface LogEntry {
  id: string;
  /** Local calendar day, YYYY-MM-DD. */
  date: string;
  /** Epoch ms when the entry was created. */
  loggedAt: number;
  meal: Meal;
  foodId: string;
  /**
   * Snapshot of the food at log time, so later edits to a custom record
   * never rewrite history.
   */
  food: Pick<Food, 'name' | 'state' | 'per100' | 'source' | 'fdcId' | 'ref' | 'sourceNote'>;
  grams: number;
  /** When the entry was last edited (epoch ms), so the newest edit wins when two devices sync. */
  updatedAt?: number;
  /** Planned for later: shown in the day but not counted until marked as eaten. */
  planned?: boolean;
  /** Time eaten, "HH:MM" (optional; the meal slot still groups it). */
  time?: string;
  /** Place within its meal, set when the person drags food into the order they ate it. */
  pos?: number;
  /** The amount that was planned, kept once a planned meal is eaten (for planned vs actual). */
  planGrams?: number;
  /** Planned meal that has been cooked/prepared but not eaten yet. */
  cooked?: boolean;
  /** The saved meal plan that put it here. */
  fromPlan?: string;
  /** Planned meal the person didn't have. Never counted. */
  skipped?: boolean;
  photoId?: string;
  note?: string;
  /** How the amount was entered ("1½ medium bowls"). Grams are always what's counted. */
  measure?: import('./units.js').EntryMeasure;
  /** Part of a plate built from several foods: the diary shows them as one meal. */
  plate?: PlateRef;
}

export interface PlateRef {
  /** Shared by every part of the same plate. */
  id: string;
  name: string;
  /** The dish the plate was started from, if any (src/data/plates.ts). */
  dish?: string;
  /** The measure this part was set in ("1 tbsp"); grams is always what's counted. */
  unit?: string;
}

export type BodyUnit = 'kg' | 'lb';
export type Theme = 'dark' | 'light' | 'system';

export interface Profile {
  name: string;
  /** When the person accepted the Terms and Privacy Policy during setup. */
  termsAcceptedAt?: number;
  /** Always stored in kg. */
  bodyWeightKg: number | null;
  goalMode: 'fixed' | 'perKg';
  /** Grams of protein per day when goalMode = fixed. */
  goalGrams: number;
  /** g/kg body weight when goalMode = perKg. */
  gramsPerKg: number;
  createdAt: number;
  /** Answers from onboarding (optional for profiles created before it existed). */
  goal?: FitnessGoal;
  /** All goals the user picked (goal = the one that sets the target). */
  goals?: FitnessGoal[];
  age?: number;
  sex?: 'female' | 'male' | 'unspecified';
  /** Pregnant or breastfeeding — raises the minimum target. */
  pregnant?: boolean;
  /** Country the user lives in / cooks from; used to tailor food suggestions. */
  country?: string;
  activity?: ActivityLevel;
  diet?: Diet;
  /** Extra eating preferences, as many as they like (Halal, Gluten-free, Keto…). */
  dietPrefs?: string[];
  /** Cuisines the person enjoys (any from around the world); used to mix suggestions. */
  cuisines?: string[];
  /** Allergies and foods they avoid; AI suggestions must leave these out. */
  avoid?: string[];
  /** Weight the person wants to reach (kg), and how fast (kg per week). */
  goalWeightKg?: number;
  /** Starting weight they set by hand; when missing, their first weigh-in is used. */
  startWeightKg?: number;
  paceKgPerWeek?: number;
  /** What gets in the way (from onboarding); shared with the AI coach. */
  obstacles?: string[];
  /** What they most want from the app (onboarding). */
  aim?: string;
  /** Kinds of exercise they do or want to try (onboarding); used for the workout guide. */
  training?: string[];
  /** Works with a trainer or dietitian. */
  hasCoach?: boolean;
  /** Profile picture kept on this device (IndexedDB photo id). */
  photoId?: string;
  /** Height in cm (for the calorie estimate). */
  heightCm?: number;
  /** 'auto' (default) = estimated from body data; 'fixed' = calorieGoal. */
  calorieMode?: 'auto' | 'fixed';
  /** Update the calorie target once a week from what the person really burns (food eaten vs weight change). */
  adaptiveTarget?: boolean;
  /** When the weekly check last ran. */
  adaptiveCheckedAt?: number;
  calorieGoal?: number;
  /** Iron support answers (optional, free); see lib/iron. */
  iron?: import('./iron.js').IronInfo;
  /** Main focus plus any secondary ones and a goal in their own words; follow-up answers by question id. */
  focus?: { primary?: string; secondary?: string[]; custom?: string; answers?: Record<string, string>; updatedAt?: number };
}

export type FitnessGoal = 'muscle' | 'fatloss' | 'maintain' | 'performance' | 'health';
export type ActivityLevel = 'sedentary' | 'light' | 'active' | 'athlete';
export type Diet = 'all' | 'flexitarian' | 'pescatarian' | 'vegetarian' | 'lacto-vegetarian' | 'ovo-vegetarian' | 'jain' | 'vegan' | 'plant-based';

export interface Reminders {
  enabled: boolean;
  /** Local times, HH:MM. */
  breakfast: string;
  lunch: string;
  dinner: string;
  /** Optional daily workout reminder (HH:MM) — skipped on days a workout is already logged. */
  workoutOn?: boolean;
  workout?: string;
  /** Optional weigh-in reminder (HH:MM) — skipped once today's weight is logged. */
  weighOn?: boolean;
  weigh?: string;
  /** Weekly planner: true = phone notifications too, false = not even in the bell. Nothing set = in the bell only. */
  planOn?: boolean;
  /** Water check in the bell (on unless switched off). */
  waterOn?: boolean;
  /** "Keep your streak going" and streak celebrations (on unless switched off). */
  streakOn?: boolean;
  /** Nutrition tips and notices: protein to go, low fibre, salt, a bigger day (on unless switched off). */
  tipsOn?: boolean;
  /** Meal plan ready to review, or about to end. */
  planNewsOn?: boolean;
  /** Last week's review is ready (Mondays). */
  reviewOn?: boolean;
  /** Kinds of account notices switched off (messages, likes, comments, followers). */
  socialOff?: import('./alertKinds.js').AlertKind[];
  /** No phone alerts from other people between these times. */
  quiet?: import('./alertKinds.js').QuietHours;
}

export interface Settings {
  theme: Theme;
  /** Grocery: the person's own pantry staples, left off Week Plan lists when they choose (default: salt, pepper, cooking oil, basic seasonings). */
  groceryStaples?: string[];
  /** Country the person shops in (ISO code), for the currency of prices they add to grocery lists. */
  shopCountry?: string;
  /** The currency they count in, when it isn't their country's ("USD"). */
  currency?: string;
  /** When the person confirmed they understand that shop prices are estimates. Until then none are shown. */
  priceNoteAt?: number;
  /** When the person allowed their details to go to the outside AI (see lib/aiOk). Unset: ask first. */
  aiOkAt?: number;
  /** When a setting was last changed here (so syncing keeps the latest choice, e.g. the colour). */
  updatedAt?: number;
  /** Personal goals that are switched on (see lib/myGoals). */
  goals?: GoalSettings;
  /** Diary days the person marked as fully logged (YYYY-MM-DD → true). */
  daysDone?: Record<string, boolean>;
  /** Smaller diary rows so more food fits on screen. */
  diaryCompact?: boolean;
  /** Coach replies the person chose to keep (My Plans & Saved → Advice). Chats stay separate. */
  coachSaved?: { id: string; title: string; text: string; createdAt: number; updatedAt?: number; /** A weekly or nutrition review rather than advice. */ kind?: 'review' }[];
  /** My Plans & Saved: a new name or "archived" for a plan, recipe or workout — the item itself isn't copied anywhere. */
  coachCreations?: Record<string, { name?: string; archived?: boolean; /** When it changed, so two phones agree. */ at?: number }>;
  /** Accent colour (green by default); works with light and dark. */
  accent?: 'green' | 'pink';
  /** The + menu: the order of its shortcuts and the ones switched off (ids from LogMenu). */
  /** v2: barcode and scan are on the menu by default (older saved menus had them hidden). */
  logMenu?: { order: string[]; hidden: string[]; v?: number };
  /** Text size inside the app: default, larger or largest (scales the whole app evenly). */
  textSize?: 'md' | 'lg' | 'xl';
  bodyUnit: BodyUnit;
  /** Body weight in stone and pounds (with bodyUnit 'lb'). Gym weights stay in pounds. */
  stone?: boolean;
  /** Calories shown as kJ instead of kcal. */
  energyUnit?: 'kcal' | 'kJ';
  waterUnit?: 'ml' | 'oz';
  /** Ramadan: the person's own suhoor and iftar times (HH:MM) while it's switched on. */
  ramadan?: { on: boolean; suhoor: string; iftar: string };
  /** The bar and plates at their gym, for the plate calculator. */
  gym?: Partial<Record<'kg' | 'lb', { bar: number; plates: number[] }>>;
  /** Lighter training weeks: how often, counted from a week that is light. */
  lighterWeeks?: { every: number; from: string };
  /** First day of the week: 0 Sunday, 1 Monday (default), 6 Saturday. */
  weekStart?: number;
  /** Exercises never to suggest again (names). */
  avoidExercises?: string[];
  /** Exercises to leave out for a while: name → the day they can be suggested again (YYYY-MM-DD). */
  restExercises?: Record<string, string>;
  adminMode: boolean;
  reminders?: Reminders;
  /** Wellness routines with a reminder: the time, and the day of the week for a weekly one (0 = Sunday). */
  routineTimes?: Record<string, { time: string; day?: number; /** Only these days (0 = Sunday). */ days?: number[]; title: string; /** Where it opens, when it isn't a library guide. */ link?: string }>;
  /** Add calories burned by logged exercise to the day's calorie budget. */
  addBurned?: boolean;
  /** How much of the exercise calories to add (percent, default 100). */
  burnedPct?: number;
  /** Training days (0 = Sunday … 6 = Saturday) that get extra calories. */
  trainingDays?: number[];
  /** Extra calories on training days. */
  trainingExtraKcal?: number;
  /** The person's own Diary sections (names, order, times); see lib/meals. */
  mealSetup?: { order: Meal[]; names?: Partial<Record<Meal, string>>; times?: Partial<Record<Meal, string>>; quick?: boolean };
  /** Nutrient tiles shown at the top of the Diary (default calories, protein, carbs, fat). */
  diaryNutrients?: string[];
  /** Nutrient focus: hide calorie numbers on Home and show protein first. */
  /** No longer used: calories are always shown. Kept so older saved settings still load. */
  hideCalories?: boolean;
  /** Gentle mode: no streaks and no over-target notices — for people who find them stressful. */
  gentle?: boolean;
  /** 'simple' shows calories and protein only; 'detailed' (default) shows every macro and nutrient. */
  tracking?: 'simple' | 'detailed' | 'photo';
  /** Hide the "What to eat next" suggestions on Home (AI only speaks when asked). */
  quietAi?: boolean;
  /** Meal slots per day, 4 (default) to 7. */
  mealsPerDay?: number;
  /** Daily water goal in ml (unset = worked out from body weight). */
  waterGoalMl?: number;
  /** Optional period tracker (Settings → Wellness). Off unless the person switches it on. */
  cycle?: import('./cycle.js').CycleSettings;
  /** Workouts per week to aim for (unset or 0 = no goal). */
  workoutsPerWeek?: number;
  /** Daily step goal (default 8,000). */
  stepGoal?: number;
  /** Daily active-calorie (movement) goal in kcal (default 350). */
  moveGoalKcal?: number;
  /** Home shows what's left (default) or what's been eaten. */
  dashView?: 'left' | 'eaten';
  /** Nutrients shown as bars on Home (default protein, carbs, fat). */
  homeNutrients?: HomeNutrient[];
  /** Optional budget for AI meal plans, in their own words (no currency assumed). */
  planBudget?: string;
  /** Nutrients the person chose to follow, most important first (Settings → Nutrients I track). */
  priorityNutrients?: HomeNutrient[];
  /** Parts of Home the person switched off (see lib/homeSections). */
  homeHidden?: string[];
  /** What the weekly planner in the Diary shows (nothing set = meals, exercise, steps, water and sleep). */
  weekCats?: WeekCat[];
  /** What the person's own bowl, plate or serving of a food weighs: food id → unit → grams. */
  myMeasures?: Record<string, Record<string, number>>;
  /** The unit used last for each food, so it opens on that one. */
  lastUnits?: Record<string, string>;
  /** Hours of sleep to aim for (default 8). */
  sleepGoalH?: number;
}

/** A meal the user saved to log again in one tap (food snapshots + the grams they weighed). */
export interface SavedMeal {
  id: string;
  name: string;
  items: { foodId: string; food: LogEntry['food']; grams: number; unit?: string }[];
  createdAt: number;
  updatedAt?: number;
  /** Built as a plate: logs as one meal and opens again in the plate builder. */
  plate?: { dish?: string };
}

/** An AI eating plan the user saved. Item weights are suggestions, never logged automatically. */
export interface SavedPlan extends Shelved {
  /** The day, or the first day of a longer plan. */
  plan: import('./plan.js').DayPlan;
  /** Every day of a plan for several days. */
  days?: import('./plan.js').DayPlan[];
  /** How it was before it was changed, newest first. */
  versions?: import('./planShelf.js').MealVersion[];
}

/** A body-weight log entry (kg), one per day. */
export interface WeightEntry { date: string; kg: number; note?: string }

/** The parts of the weekly planner (see lib/weekPlan). */
export type WeekCat = 'meals' | 'workout' | 'steps' | 'water' | 'sleep' | 'recovery' | 'supplement' | 'wellness' | 'body' | 'prep';

/** A body measurement (always stored in cm). */
export interface MeasurementEntry { id: string; date: string; site: string; cm: number; note?: string; createdAt: number }

/** A progress photo (image kept on this device in IndexedDB). */
export interface ProgressPhoto { id: string; photoId: string; date: string; kg?: number }

/** Personal goals (see lib/myGoals). */
export type GoalKind = 'weight' | 'protein' | 'calories' | 'water' | 'workouts' | 'distance' | 'strength' | 'iron';
export interface GoalSetting { on: boolean; paused?: boolean; done?: boolean; target?: number; deadline?: string; updatedAt?: number }
export type GoalSettings = Partial<Record<GoalKind, GoalSetting>>;

/** A night's sleep, logged for the day you woke up. */
/** A note about a whole day or one of its meals. */
export interface DayNote { text: string; updatedAt: number }
export interface SleepEntry { hours: number; /** 'phone' = read from Apple Health or Health Connect; 'typed' = entered or removed by the person. */ source?: 'phone' | 'typed'; quality?: 'poor' | 'ok' | 'good'; /** Bed and wake times (HH:MM) when entered that way. */ bed?: string; wake?: string; /** Daytime naps, on top of the night. `start` is HH:MM. */ naps?: { id: string; minutes: number; start?: string }[]; updatedAt: number }

/** A ready-made workout the person marked with a heart. `id` is "lib-<number>" (online library) or "quick-<name>" (on the phone). */
export interface FavWorkout { id: string; name: string; detail: string; createdAt: number }

/** Nutrients that can show on Home. Protein and carbs always show; the rest are picked. */
/** netCarbs = carbs minus fibre, worked out from the two (for low-carb eating). */
export type HomeNutrient = 'protein' | 'carbs' | 'netCarbs' | 'fat' | 'fiber' | 'water' | import('./nutrients.js').ExtraKey;

/** The person's own category of foods, like "Work snacks". */
export interface FoodGroup { id: string; name: string; foodIds: string[]; createdAt: number; updatedAt: number }
