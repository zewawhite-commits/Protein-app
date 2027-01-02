import { bodyW, energy } from '@/lib/show';
import { NATIVE } from '@/lib/web';
import { AvoidPicker } from '@/components/Allergy';
import { PickField } from '@/components/PickField';
import { FREE_SHORT, PLUS_SHORT } from '@/lib/plans';
import { trackStep } from '@/lib/feedback';
import { Logo } from '@/components/Logo';
import { useNavigate } from 'react-router-dom';
import { DIET_PREFS, TRAINING } from '@/lib/cuisines';
import { createContext, useContext, useState, type ReactNode, useEffect, useLayoutEffect, useRef } from 'react';
import { Apple, BarChart3, CalendarClock, HandHeart, Lightbulb, Smile, Sun, ArrowLeft, ArrowRight, Check, Bike, Coffee, Droplet, Drumstick, Dumbbell, Flame, HeartPulse, Leaf, Loader2, Mail, Pencil, Phone, Rabbit, Scale, Sofa, Soup, ThumbsDown, ThumbsUp, Trophy, Turtle, Fish, Salad, Utensils, Wheat, Zap, Footprints } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useFirstSyncDone } from '@/lib/account';
import { accountsEnabled, sendPhoneCode, toE164, useSession, verifyPhoneCode } from '@/lib/account';
import { EmailAuth, QuickSignIn } from '@/components/SignIn';
import { getAuthDraft, pendingEmail, setAuthDraft, setPending } from '@/lib/gate';
import { DIAL_CODES } from '@/lib/dialCodes';
import { COUNTRY_DATA } from '@/lib/countries';
import { primaryGoal, suggestGramsPerKg, suggestionReason } from '@/lib/goals';
import { COUNTRIES } from '@/lib/countries';
import { CUISINES } from '@/lib/cuisines';
import { dailyGoal, fromKg, round1, toKg } from '@/lib/nutrition';
import { dailyTargets, noDeficit, realPace, weeksToGoal } from '@/lib/energy';
import { Buddy, type Mood } from '@/components/onboarding/Buddy';
import { Dial, WeightScale, FirstPlate, PlanSoFar, firstFoods, plateItems } from '@/components/onboarding/Interactive';
import { mealForNow, todayKey } from '@/lib/dates';
import type { ActivityLevel, Diet, FitnessGoal } from '@/lib/types';
import { Segmented, cx, fmt } from '@/components/ui';
import { plannedPrice } from '@/lib/premium';
import { BrandName, burst, haptic, toast } from '@/components/fx';
import { DEFAULT_REMINDERS } from '@/components/Notifications';
import { FoodVisual } from '@/components/FoodIcon';
import { useFoodDb } from '@/lib/hooks';
import { searchFoods } from '@/lib/foods';

type Option<T> = { value: T; label: string; sub: string; icon?: typeof Dumbbell };

const GOALS: Option<FitnessGoal>[] = [
  { value: 'muscle', label: 'Build muscle', sub: 'Gain strength and size', icon: Dumbbell },
  { value: 'fatloss', label: 'Lose fat', sub: 'Keep muscle while leaning out', icon: Flame },
  { value: 'performance', label: 'Sports performance', sub: 'Train, recover, compete', icon: Trophy },
  { value: 'maintain', label: 'Maintain', sub: 'Stay where I am', icon: Scale },
  { value: 'health', label: 'Eat healthier', sub: 'Enough protein, every day', icon: HeartPulse },
];
const ACTIVITY: Option<ActivityLevel>[] = [
  { value: 'sedentary', label: '0 workouts', sub: 'Mostly sitting', icon: Sofa },
  { value: 'light', label: '1–2 a week', sub: 'Workouts now and then', icon: Footprints },
  { value: 'active', label: '3–5 a week', sub: 'Train 3–5 days a week', icon: Bike },
  { value: 'athlete', label: '6+ a week', sub: 'Dedicated athlete', icon: Trophy },
];
const DIETS: Option<Diet>[] = [
  { value: 'all', label: 'No dietary restrictions', sub: 'Meat, fish, dairy, eggs and plants', icon: Utensils },
  { value: 'flexitarian', label: 'Flexitarian', sub: 'Mostly plants, sometimes meat or fish', icon: Salad },
  { value: 'pescatarian', label: 'Pescatarian', sub: 'Fish and seafood, no meat', icon: Fish },
  { value: 'vegetarian', label: 'Vegetarian', sub: 'No meat or fish; dairy and eggs fine', icon: Salad },
  { value: 'lacto-vegetarian', label: 'Lacto-vegetarian', sub: 'Vegetarian with dairy, no eggs', icon: Salad },
  { value: 'ovo-vegetarian', label: 'Ovo-vegetarian', sub: 'Vegetarian with eggs, no dairy', icon: Salad },
  { value: 'jain', label: 'Jain', sub: 'Vegetarian, no eggs, roots, onion or garlic', icon: Salad },
  { value: 'vegan', label: 'Vegan', sub: 'No animal foods at all', icon: Leaf },
  { value: 'plant-based', label: 'Plant-based', sub: 'Whole plant foods, no animal foods', icon: Leaf },
];

const OBSTACLES: [string, typeof Dumbbell][] = [['Lack of consistency', BarChart3], ['Busy schedule', CalendarClock], ['Unhealthy eating habits', Utensils], ['No meal ideas', Lightbulb], ['Lack of support', HandHeart], ['Cravings & snacking', Coffee], ['Eating out a lot', Soup], ['Don’t know what to eat', Salad]];
const AIMS: Option<string>[] = [
  { value: 'Eat and live healthier', label: 'Eat and live healthier', sub: 'Better food, most days', icon: Apple },
  { value: 'More energy and a better mood', label: 'More energy, better mood', sub: 'Feel good through the day', icon: Sun },
  { value: 'Stay motivated and consistent', label: 'Stay motivated and consistent', sub: 'Keep going when life gets busy', icon: Zap },
  { value: 'Feel better about my body', label: 'Feel better about my body', sub: 'Confidence, at your own pace', icon: Smile },
];

const PLAN_CHOICES = [
  { tier: 'free' as const, name: 'Free', badge: '', perks: FREE_SHORT },
  { tier: 'pro' as const, name: 'Plus', badge: 'Everything in Free, plus', perks: PLUS_SHORT },
];

/** Setup answers are kept on this phone until setup is finished, so leaving the app (to open the
 * email with the code, say) and coming back carries on where the person stopped. */
const DRAFT_KEY = 'nutivili-onboarding';
let draft: Record<string, unknown> = (() => { try { return JSON.parse(localStorage.getItem(DRAFT_KEY) ?? '{}') as Record<string, unknown>; } catch { return {}; } })();
function useSaved<T>(key: string, init: T | (() => T)): [T, (v: T | ((cur: T) => T)) => void] {
  const [v, setV] = useState<T>(() => (key in draft ? (draft[key] as T) : typeof init === 'function' ? (init as () => T)() : init));
  useEffect(() => {
    draft = { ...draft, [key]: v };
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* storage blocked */ }
  }, [key, v]);
  return [v, setV as (v: T | ((cur: T) => T)) => void];
}
export function clearOnboardingDraft() { draft = {}; try { localStorage.removeItem(DRAFT_KEY); } catch { /* blocked */ } }

export default function Onboarding() {
  const navigate = useNavigate();
  const session = useSession();
  // Just signed in (Google or an email link) with no profile yet: go straight into the questions.
  const autoStarted = useRef(false);
  const saveProfile = useStore((s) => s.saveProfile);
  const addEntry = useStore((s) => s.addEntry);
  const { db } = useFoodDb();
  const unit = useStore((s) => s.settings.bodyUnit);
  const updateSettings = useStore((s) => s.updateSettings);

  const [step, setStep] = useSaved('step2', 0);
  const [goals, setGoals] = useSaved<FitnessGoal[]>('goals', []);
  const [activity, setActivity] = useSaved<ActivityLevel | undefined>('activity', undefined);
  const [diets, setDiets] = useSaved<Diet[]>('diets', []);
  const [dietPrefs, setDietPrefs] = useSaved<string[]>('dietPrefs', []);
  // The most flexible style picked sets what we suggest (e.g. vegetarian + pescatarian → fish is fine).
  const diet: Diet | undefined = diets[0];
  const [cuisines, setCuisines] = useSaved<string[]>('cuisines', []);
  const [avoid, setAvoid] = useSaved<string[]>('avoid', []);
  const [name, setName] = useSaved('name', '');
  const [age, setAge] = useSaved('age', '');
  const [sex, setSex] = useSaved<'female' | 'male' | 'unspecified'>('sex', 'unspecified');
  const [sexPicked, setSexPicked] = useSaved('sexPicked', false);
  const [pregnant, setPregnant] = useSaved('pregnant', false);
  const [pregnantPicked, setPregnantPicked] = useSaved('pregnantPicked', false);
  const [country, setCountry] = useSaved('country', () => {
    const region = (navigator.language.split('-')[1] ?? '').toUpperCase();
    return COUNTRY_DATA.find(([iso]) => iso === region)?.[1] ?? '';
  });
  const [weight, setWeight] = useSaved('weight', '');
  const [gPerKg, setGPerKg] = useSaved('gPerKg', 1.6);

  const weightNum = Number(weight.replace(',', '.'));
  const [minW, maxW] = unit === 'kg' ? [25, 300] : [55, 660];
  const weightOk = weightNum >= minW && weightNum <= maxW;
  const weightKg = weightOk ? toKg(weightNum, unit) : null;
  const weightError = weight && !weightOk ? `Enter a weight between ${minW} and ${maxW} ${unit}.` : '';
  // Height: cm, or feet + inches when the user weighs in pounds.
  const [heightCm, setHeightCm] = useSaved('heightCm', '');
  const [heightFt, setHeightFt] = useSaved('heightFt', '');
  const [heightIn, setHeightIn] = useSaved('heightIn', '');
  const heightNum = unit === 'kg' ? Number(heightCm) : (Number(heightFt) * 12 + Number(heightIn || 0)) * 2.54;
  const heightOk = heightNum >= 100 && heightNum <= 250;
  const heightTyped = unit === 'kg' ? !!heightCm : !!heightFt;
  const heightError = heightTyped && !heightOk ? (unit === 'kg' ? 'Enter a height between 100 and 250 cm.' : 'Enter a height between 3 ft 4 in and 8 ft 2 in.') : '';
  const ageNum = Number(age);
  const ageOk = !age || (ageNum >= 13 && ageNum <= 110);
  const isPregnant = sex === 'female' && pregnant && !(ageNum > 55);
  const person = { age: ageNum || undefined, pregnant: isPregnant };
  // Extra answers (Cal AI-style interview).
  const [goalWeight, setGoalWeight] = useSaved('goalWeight', '');
  const [pace, setPace] = useSaved('pace', 0.5);
  const [training, setTraining] = useSaved<string[]>('training', []);
  const [planChoice, setPlanChoice] = useSaved<'free' | 'plus' | 'pro'>('planChoice', 'free');
  const [billing, setBilling] = useSaved<'monthly' | 'yearly'>('billing', 'monthly');
  const [obstacles, setObstacles] = useSaved<string[]>('obstacles', []);
  const [aim, setAim] = useSaved<string | undefined>('aim', undefined);
  const [hasCoach, setHasCoach] = useSaved<boolean | undefined>('hasCoach', undefined);
  const [kcalOverride, setKcalOverride] = useSaved<number | undefined>('kcalOverride', undefined);
  const [proteinOverride, setProteinOverride] = useSaved<number | undefined>('proteinOverride', undefined);
  // Foods tapped on the first plate (food id → how many).
  const [picks, setPicks] = useSaved<Record<string, number>>('picks', {});
  // Lose, gain or stay: asked after height and weight so we can show their healthy range.
  const [termsAt, setTermsAt] = useSaved<number | undefined>('termsAt', undefined);
  const [direction, setDirection] = useSaved<'lose' | 'gain' | 'maintain' | undefined>('direction', undefined);
  const wantsChange = direction ? direction !== 'maintain' : goals.includes('fatloss') || goals.includes('muscle');
  const mayBePregnant = sex === 'female' && !(ageNum > 55);
  // One question on each screen, in four parts. Training type, challenges and reminders can be set later in Settings.
  const parts: string[][] = [
    ['buddy', 'goals', 'aim', 'obstacles'],
    ['name', 'sex', 'age', ...(mayBePregnant ? ['pregnant'] : []), 'height', 'weight', 'direction', ...(wantsChange ? ['goalweight'] : []), 'activity'],
    ['diet', 'prefs', 'country', 'cuisines', 'avoid'],
    ['terms', 'building', 'plan', 'plate', ...(accountsEnabled ? ['tryfree'] : []), ...(NATIVE ? [] : ['choose'])],
  ];
  const flow = ['welcome', ...parts.flat()];
  // Signed out and not waiting for a code: start from the welcome screen.
  useEffect(() => { if (accountsEnabled && session === null && !pendingEmail() && step > 0) setStep(0); }, [session]); // eslint-disable-line react-hooks/exhaustive-deps
  const at = flow[Math.min(step, flow.length - 1)];
  // Signed in: wait until the account's saved data has loaded. If it has a profile, the app goes
  // straight to Home; only a brand-new account gets the setup questions.
  const synced = useFirstSyncDone(session?.user.id);
  useEffect(() => { if (at === 'welcome' && session && synced && !autoStarted.current) { autoStarted.current = true; next(); } }, [at, session, synced]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { trackStep(`${String(flow.indexOf(at) + 1).padStart(2, '0')}-${at}`); }, [at]); // eslint-disable-line react-hooks/exhaustive-deps
  const accent = useStore((s) => s.settings.accent ?? 'green');
  useEffect(() => { document.documentElement.dataset.accent = at === 'welcome' ? 'green' : accent; }, [accent, at]);
  // Every question starts at its top, however far down the last one was.
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [at]);
  const STEPS = flow.length;
  const next = () => setStep((s) => Math.min(STEPS - 1, s + 1));
  // A single-choice answer moves on by itself, once, after the choice has been seen.
  const answer = (set: () => void) => { haptic(); set(); setTimeout(() => setStep((s) => (s === step ? Math.min(STEPS - 1, s + 1) : s)), 260); };
  const back = () => setStep((s) => Math.max(0, s - 1));
  const goalWeightNum = Number(goalWeight.replace(',', '.'));
  const goalWeightRaw = goalWeightNum >= minW && goalWeightNum <= maxW ? toKg(goalWeightNum, unit) : undefined;
  // Don't set a target below a healthy weight for their height (BMI 18.5).
  const minHealthyKg = heightOk && heightNum ? 18.5 * (heightNum / 100) ** 2 : undefined;
  const goalTooLow = !!(goalWeightRaw && minHealthyKg && goalWeightRaw < minHealthyKg - 0.05);
  const healthy: [number, number] | undefined = minHealthyKg ? [minHealthyKg, 24.9 * (heightNum / 100) ** 2] : undefined;
  const bmi = weightKg && heightOk ? weightKg / (heightNum / 100) ** 2 : undefined;
  const goalWeightKg = goalTooLow ? undefined : goalWeightRaw;
  const losing = goalWeightKg != null && weightKg != null && goalWeightKg < weightKg;

  function pickActivity(a: ActivityLevel) {
    setActivity(a);
    setGPerKg(suggestGramsPerKg(primaryGoal(goals.length ? goals : ['health'], a), a, person));
  }

  // The goal that sets the target (the one needing the most protein).
  const goal: FitnessGoal | undefined = goals.length ? primaryGoal(goals, activity ?? 'active') : undefined;

  const toggleGoal = (g: FitnessGoal) => setGoals((cur) => (cur.includes(g) ? cur.filter((x) => x !== g) : [...cur, g]));

  function finish() {
    if (!ageOk) return;
    if (!weightKg) return;
    clearOnboardingDraft();
    saveProfile({
      name: name.trim() || session?.user.user_metadata?.full_name?.split(' ')[0] || '',
      bodyWeightKg: round1(weightKg),
      goalMode: 'perKg',
      gramsPerKg: gPerKg,
      goalGrams: Math.round(weightKg * gPerKg),
      createdAt: Date.now(),
      goal,
      goals,
      age: ageNum || undefined,
      sex,
      pregnant: isPregnant ? true : undefined,
      country: country || undefined,
      activity,
      diet,
      dietPrefs: dietPrefs.length ? dietPrefs : undefined,
      heightCm: heightOk ? Math.round(heightNum) : undefined,
      cuisines: cuisines.length ? cuisines : undefined,
      avoid: avoid.length ? avoid : undefined,
      calorieMode: kcalOverride ? 'fixed' : 'auto',
      calorieGoal: kcalOverride,
      ...(proteinOverride ? { goalMode: 'fixed' as const, goalGrams: proteinOverride } : {}),
      goalWeightKg: goalWeightKg ? round1(goalWeightKg) : undefined,
      paceKgPerWeek: goalWeightKg ? pace : undefined,
      obstacles: obstacles.length ? obstacles : undefined,
      aim,
      training: training.length ? training : undefined,
      hasCoach,
      termsAcceptedAt: termsAt ?? Date.now(),
    });
    for (const { food, grams, times } of plateItems(firstFoods(db, { diet, dietPrefs, avoid }), picks)) addEntry({ date: todayKey(), meal: mealForNow(), food, grams: Math.round(grams * times) });
  }

  if (session && !synced) return <div className="grid min-h-dvh place-items-center text-silver"><p className="flex items-center gap-2"><Loader2 size={18} className="animate-spin" /> Loading your account…</p></div>;
  if (at === 'welcome') return <Welcome signedIn={!!session} email={session?.user.email} onStart={next} />;

  const total = proteinOverride ?? (weightKg ? dailyGoal({ goalMode: 'perKg', gramsPerKg: gPerKg, bodyWeightKg: weightKg, goalGrams: 0 }) : 0);
  const draftProfile = {
    name: '', goalMode: 'perKg' as const, goalGrams: 0, gramsPerKg: gPerKg, createdAt: 0, bodyWeightKg: weightKg, heightCm: heightOk ? heightNum : undefined,
    age: ageNum || undefined, sex, pregnant: isPregnant, goals, activity,
    goalWeightKg, paceKgPerWeek: goalWeightKg ? pace : undefined,
    calorieMode: kcalOverride ? ('fixed' as const) : ('auto' as const), calorieGoal: kcalOverride,
  };
  const targets = weightKg ? dailyTargets(draftProfile, total) : null;
  // Calories stop at a safe minimum, so the date uses the pace they really give, not always the one picked.
  const reached = realPace(draftProfile) ?? pace;
  const weeks = weightKg ? weeksToGoal({ bodyWeightKg: weightKg, goalWeightKg, paceKgPerWeek: reached }) : null;
  const heldBack = losing && reached < pace - 0.02;
  const showPlan = !!targets && ['goalweight', 'activity', 'diet', 'prefs', 'country', 'cuisines', 'avoid'].includes(at);
  // Typed values follow when the unit changes, so 70 kg never turns into 70 lb.
  const changeUnit = (u: 'kg' | 'lb') => {
    if (u === unit) return;
    if (weightNum) setWeight(String(round1(fromKg(toKg(weightNum, unit), u))));
    if (goalWeightNum) setGoalWeight(String(round1(fromKg(toKg(goalWeightNum, unit), u))));
    if (heightOk) { if (u === 'kg') { if (Math.round(Number(heightCm) / 2.54) !== Math.round(heightNum / 2.54)) setHeightCm(String(Math.round(heightNum))); } else setInches(Math.round(heightNum / 2.54)); }
    updateSettings({ bodyUnit: u });
  };
  const setInches = (n: number) => { setHeightFt(String(Math.floor(n / 12))); setHeightIn(String(n % 12)); };
  const goalDate = weeks ? new Date(Date.now() + weeks * 7 * 86400000) : null;

  const first = name.trim().split(/\s+/)[0];
  const fed = Object.values(picks).reduce((a, b) => a + b, 0);
  // What Nuvi says above each question: a reply to the answer just given.
  const TALK: Record<string, [string, Mood]> = {
    goals: ['Great, that suits me!', 'happy'],
    aim: [goals.length > 1 ? `${goals.length} goals? We can do that.` : { muscle: 'Strong choice!', fatloss: 'We’ll take it at a steady pace.', performance: 'Game on!', maintain: 'Balance is a good goal.', health: 'Lovely. Small steps count.' }[goals[0] ?? 'health'], goals.includes('muscle') || goals.includes('performance') ? 'strong' : 'cheer'],
    obstacles: ['I like that.', 'curious'],
    name: [obstacles.length ? 'That happens to a lot of us. I’ll help.' : 'Good to know.', 'care'],
    sex: [first ? `Nice to meet you, ${first}!` : 'Nice to meet you!', 'hello'],
    age: ['Thank you.', 'happy'],
    pregnant: ['So your food target is safe.', 'care'],
    height: ['Now your size.', 'curious'],
    weight: ['No judgement here.', 'care'],
    direction: ['Here’s your healthy range.', 'curious'],
    goalweight: [direction === 'gain' ? 'Let’s build you up.' : 'Slow and steady lasts.', direction === 'gain' ? 'strong' : 'happy'],
    activity: ['Your plan is taking shape!', 'cheer'],
    diet: [activity === 'sedentary' ? 'Everyone starts somewhere.' : activity === 'athlete' ? 'That’s serious training!' : 'Nice and active!', activity === 'athlete' || activity === 'active' ? 'strong' : 'happy'],
    prefs: [diet && diet !== 'all' ? `${DIETS.find((d) => d.value === diet)!.label}, got it.` : 'I eat everything too.', 'yum'],
    country: ['Almost there.', 'happy'],
    cuisines: [country ? `${country}! Good food there.` : 'I love trying new food.', 'hungry'],
    avoid: [cuisines.length ? `${cuisines[0]} food? Yum!` : 'Noted.', cuisines.length ? 'yum' : 'happy'],
    terms: [avoid.length ? 'Got it. I’ll flag those.' : 'One last thing.', 'care'],
    plate: [fed ? (fed > 3 ? 'So good! Any more?' : 'Mmm, thank you!') : 'I’m hungry! Feed me what you ate.', fed ? 'yum' : 'hungry'],
    choose: ['Free is a great place to start.', 'happy'],
  };

  return (
    <Talk.Provider value={TALK[at] ?? null}>
    <div className="setup mx-auto flex min-h-dvh max-w-lg flex-col px-5 pb-8">
      <header className="pt-safe flex items-center gap-4 pb-6">
        <button onClick={back} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }} aria-label="Back">
          <ArrowLeft size={20} />
        </button>
        <div className="flex flex-1 gap-1.5" role="progressbar" aria-label="Setup" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((step / (STEPS - 1)) * 100)}>
          {parts.map((part, i) => {
            const before = 1 + parts.slice(0, i).flat().length, done = Math.min(1, Math.max(0, (step - before + 1) / part.length));
            return <div key={i} className="h-2 flex-1 overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-accent transition-all duration-500" style={{ width: `${done * 100}%` }} /></div>;
          })}
        </div>
      </header>

      {showPlan && targets && <PlanSoFar kcal={targets.kcal} protein={total} />}
      <div key={step} className="flex flex-1 animate-fade-up flex-col">
        {at === 'buddy' && (
          <div className="flex flex-1 flex-col items-center text-center">
            <div className="flex-1" />
            <Buddy mood="hello" size={210} />
            <h1 className="mt-6 text-[32px] font-extrabold leading-[1.1] tracking-tight">Hi, I’m Nuvi!</h1>
            <p className="mt-2 max-w-[290px] text-[16px] text-silver">A few quick questions and your plan is ready.</p>
            <div className="flex-1" />
            <button onClick={next} className="btn-primary mt-8 w-full">Let’s go</button>
          </div>
        )}
        {at === 'goals' && (
          <Question title="What are your goals?" sub="They set your calories and protein. Pick all that apply.">
            {GOALS.map((o) => <Choice key={o.value} option={o} multi selected={goals.includes(o.value)} onClick={() => toggleGoal(o.value)} />)}
            <div className="flex-1" />
            <button onClick={next} disabled={!goals.length} className="btn-primary mt-6 w-full">
              Continue{goals.length > 1 ? ` · ${goals.length} goals` : ''}
            </button>
          </Question>
        )}
        {at === 'activity' && (
          <Question title="How many workouts do you do per week?" sub="So your calories match how much you move.">
            {ACTIVITY.map((o) => <Choice key={o.value} option={o} selected={activity === o.value} onClick={() => answer(() => pickActivity(o.value))} />)}
          </Question>
        )}
        {at === 'diet' && (
          <Question title="How do you eat?" sub="So we only suggest food you eat.">
            {DIETS.map((o) => <Choice key={o.value} option={o} selected={diets.includes(o.value)} onClick={() => answer(() => setDiets([o.value]))} />)}
            <button onClick={() => { setDiets([]); next(); }} className="mt-2 h-12 w-full font-bold text-silver">Skip for now</button>
          </Question>
        )}
        {at === 'prefs' && (
          <Question title="Anything else about how you eat?" sub="So meal ideas fit you. Pick as many as you like.">
            <div className="flex flex-wrap gap-2.5">
              {DIET_PREFS.map((c) => (
                <button key={c} onClick={() => { haptic(); setDietPrefs((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c])); }} aria-pressed={dietPrefs.includes(c)} className={cx('inline-flex h-12 items-center gap-2 rounded-full px-5 text-[15px] font-semibold transition-colors duration-150 active:scale-95', dietPrefs.includes(c) ? 'bg-accent text-white' : 'bg-raised text-ink')}>
                  {c}{dietPrefs.includes(c) && <Check size={16} strokeWidth={3} />}
                </button>
              ))}
            </div>
            <div className="flex-1" />
            <button onClick={next} className="btn-primary mt-6 w-full">{dietPrefs.length ? <Next /> : 'Nothing else'}</button>
          </Question>
        )}
        {at === 'country' && (
          <Question title="Where do you live?" sub="For foods and portions you’ll know.">
            <select id="ob-country" aria-label="Where do you live?" className="field !h-[60px] !rounded-full !px-6 text-[17px]" value={country} onChange={(e) => setCountry(e.target.value)}>
              <option value="">Choose a country</option>
              {COUNTRIES.map((c) => <option key={c}>{c}</option>)}
            </select>
            <div className="flex-1" />
            <button onClick={next} className="btn-primary mt-6 w-full">{country ? <Next /> : 'Skip for now'}</button>
          </Question>
        )}
        {at === 'training' && (
          <Question title={activity === 'sedentary' ? 'What would you like to try?' : 'What kind of exercise do you do?'} sub="Pick all that apply — your AI workout guide is built around them.">
            <div className="flex flex-wrap gap-2">
              {TRAINING.map((c) => (
                <button key={c} onClick={() => { haptic(); setTraining((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c])); }} className={cx('chip !h-11', training.includes(c) && 'chip-on')}>
                  {training.includes(c) && <Check size={15} strokeWidth={3} />}{c}
                </button>
              ))}
            </div>
            <div className="flex-1" />
            <button onClick={next} className="btn-primary mt-6 w-full">{training.length ? 'Continue' : 'Skip for now'}</button>
          </Question>
        )}

        {at === 'cuisines' && (
          <Question title="Which cuisines do you love?" sub="So meal ideas are food you enjoy.">
            <PickField label="Cuisines" placeholder="Choose cuisines" options={CUISINES.map((value) => ({ value }))} picked={cuisines} onToggle={(c) => setCuisines((cur) => (cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c]))} testId="cuisine" />
            <div className="flex-1" />
            <button onClick={next} className="btn-primary mt-6 w-full">{cuisines.length ? <Next /> : 'Skip for now'}</button>
          </Question>
        )}
        {at === 'avoid' && (
          <Question title="Any allergies or foods you avoid?" sub="We warn you when a food seems to contain them.">
            <AvoidPicker avoid={avoid} setAvoid={setAvoid} />
            <div className="flex-1" />
            <button onClick={next} className="btn-primary mt-6 w-full">{avoid.length ? <Next /> : 'None'}</button>
          </Question>
        )}
        {at === 'terms' && (
          <Question title="Terms and privacy" sub="Please read this before you start.">
            <div className="max-h-[46dvh] overflow-y-auto rounded-3xl bg-surface p-5 text-[14px] leading-relaxed text-silver" style={{ boxShadow: 'var(--shadow)' }} tabIndex={0} aria-label="Summary of the terms">
              <p className="font-bold text-ink">Not medical advice</p>
              <p className="mt-1">Nutivili helps you track food, weight and exercise. It is for general information only and is not medical, dietary or treatment advice. Talk to a doctor or registered dietitian before changing your diet, especially if you are pregnant, under 18, have diabetes, kidney disease, an eating disorder or another medical condition.</p>
              <p className="mt-4 font-bold text-ink">Estimates can be wrong</p>
              <p className="mt-1">Nutrition values come from official food tables, product labels and standard recipes. Photo scans, voice logging and the coach use AI and give estimates that can be wrong. Check amounts and correct anything that looks off. You use the app at your own risk.</p>
              <p className="mt-4 font-bold text-ink">Your data</p>
              <p className="mt-1">Your food diary, weight and workouts are yours. They are saved on this phone and, when you have an account, in your private cloud copy. We never sell them. You can download everything (CSV or JSON) or delete your account at any time in Settings. Photos you scan are sent to our AI provider, Anthropic, only to recognise the food. We ask you first.</p>
              <p className="mt-4 font-bold text-ink">Plans</p>
              <p className="mt-1">{NATIVE ? 'Free stays free.' : 'Free stays free. Plus costs $8.99 a month and you can cancel any time.'}</p>
              <p className="mt-4">Full documents: <a href="/terms" target="_blank" className="font-semibold text-accent underline">Terms of Service</a> · <a href="/privacy" target="_blank" className="font-semibold text-accent underline">Privacy Policy</a></p>
            </div>
            <label className="mt-4 flex items-start gap-3 px-1 text-[14px] leading-relaxed">
              <input type="checkbox" checked={!!termsAt} onChange={(e) => setTermsAt(e.target.checked ? Date.now() : undefined)} className="mt-0.5 h-5 w-5 shrink-0 accent-[rgb(var(--accent))]" aria-label="I agree to the Terms of Service and Privacy Policy" />
              <span>I have read and agree to the Terms of Service and Privacy Policy, and I understand Nutivili is not medical advice.</span>
            </label>
            <div className="flex-1" />
            <button onClick={next} disabled={!termsAt} className="btn-primary mt-6 w-full">I agree and continue</button>
          </Question>
        )}
        {at === 'name' && (
          <Question title="What should I call you?" sub="Only so I can greet you.">
            <input id="ob-name" aria-label="First name" className="field !h-[60px] !rounded-full !px-6 text-[18px]" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') next(); }} placeholder="First name" autoComplete="given-name" enterKeyHint="next" />
            <div className="flex-1" />
            <button onClick={next} className="btn-primary mt-6 w-full">{first ? <Next /> : 'Skip for now'}</button>
          </Question>
        )}
        {at === 'sex' && (
          <Question title="What’s your sex?" sub="Bodies burn energy differently, so this changes your calories.">
            {([['female', 'Female'], ['male', 'Male'], ['unspecified', 'Rather not say']] as const).map(([v, l]) => (
              <Choice key={v} option={{ value: v, label: l, sub: '' }} selected={sexPicked && sex === v} onClick={() => answer(() => { setSex(v); setSexPicked(true); })} />
            ))}
          </Question>
        )}
        {at === 'age' && (
          <Question title="How old are you?" sub="Calorie and vitamin needs change with age.">
            <Dial id="ob-age" label="Age" unit="years" value={ageNum >= 13 && ageNum <= 110 ? ageNum : null} show={age} min={13} max={100} start={30} onChange={(v) => setAge(String(v))} onType={(v) => setAge(v.replace(/\D/g, '').slice(0, 3))} error={!ageOk} />
            {!ageOk && <p className="text-center text-sm text-danger" role="alert">Enter an age between 13 and 110.</p>}
            <div className="flex-1" />
            <button onClick={next} disabled={!age || !ageOk} className="btn-primary mt-6 w-full">{age && ageOk ? <Next /> : 'Enter your age'}</button>
          </Question>
        )}
        {at === 'pregnant' && (
          <Question title="Are you pregnant or breastfeeding?" sub="Your needs are higher, and we won’t plan a calorie cut.">
            {([[true, 'Yes'], [false, 'No']] as const).map(([v, l]) => (
              <Choice key={l} option={{ value: v, label: l, sub: '' }} selected={pregnantPicked && pregnant === v} onClick={() => answer(() => { setPregnant(v); setPregnantPicked(true); })} />
            ))}
          </Question>
        )}
        {at === 'height' && (
          <Question title="How tall are you?" sub="Height is part of your calorie sum.">
            <div className="flex justify-center"><Segmented value={unit} onChange={changeUnit} options={[{ value: 'kg', label: 'kg · cm' }, { value: 'lb', label: 'lb · ft' }]} /></div>
            {unit === 'kg'
              ? <Dial id="ob-height" label="Height" unit="cm" value={heightOk ? heightNum : null} show={heightCm} min={130} max={215} start={168} onChange={(v) => setHeightCm(String(v))} onType={(v) => setHeightCm(v.replace(/\D/g, '').slice(0, 3))} error={!!heightError} />
              : <Dial id="ob-height" label="Height" value={heightOk ? Math.round(heightNum / 2.54) : null} show={heightOk ? `${Math.floor(Math.round(heightNum / 2.54) / 12)} ft ${Math.round(heightNum / 2.54) % 12} in` : ''} min={51} max={84} start={66} onChange={setInches} />}
            {heightError && <p className="mt-1 text-sm text-danger" role="alert">{heightError}</p>}
            <div className="flex-1" />
            <button onClick={next} disabled={!heightOk} className="btn-primary mt-6 w-full">{heightOk ? <Next /> : 'Enter your height'}</button>
          </Question>
        )}
        {at === 'weight' && (
          <Question title="What do you weigh now?" sub="The starting point for your calories and protein.">
            <div className="flex justify-center"><Segmented value={unit} onChange={changeUnit} options={[{ value: 'kg', label: 'kg · cm' }, { value: 'lb', label: 'lb · ft' }]} /></div>
            <Dial id="ob-weight" label="Weight" unit={unit} value={weightOk ? weightNum : null} show={weight} min={unit === 'kg' ? 35 : 80} max={unit === 'kg' ? 180 : 400} start={unit === 'kg' ? 70 : 155} onChange={(v) => setWeight(String(v))} onType={(v) => setWeight(v.replace(/[^\d.,]/g, ''))} error={!!weightError} />
            {weightError && <p className="mt-1 text-sm text-danger" role="alert">{weightError}</p>}
            <div className="flex-1" />
            <button onClick={() => { setGPerKg(suggestGramsPerKg(primaryGoal(goals.length ? goals : ['health'], activity ?? 'active'), activity ?? 'active', person)); next(); }} disabled={!weightKg} className="btn-primary mt-6 w-full">{weightKg ? <Next /> : 'Enter your weight'}</button>
          </Question>
        )}
        {at === 'direction' && (
          <Question title="Do you want to lose or gain weight?" sub="This decides if you eat under or over what you burn.">
            {healthy && weightKg && (
              <div className="mb-5 text-center">
                <p className="num text-[46px] font-extrabold leading-none tracking-tight">{fmt(fromKg(healthy[0], unit), 0)}–{fmt(fromKg(healthy[1], unit), 0)} <span className="text-lg font-semibold text-silver">{unit}</span></p>
                <WeightScale healthy={healthy} now={weightKg} />
                <p className="text-[15px] leading-relaxed text-silver">
                  You weigh <b className="text-ink">{bodyW(weightKg, unit)}</b> (BMI {fmt(bmi!, 1)}).{' '}
                  {weightKg < healthy[0] ? 'That’s below the healthy range, so gaining a little is a good idea.' : weightKg > healthy[1] ? `Getting to about ${fmt(fromKg(healthy[1], unit), 0)} ${unit} would put you in the healthy range.` : 'That’s within the healthy range.'}
                </p>
                <p className="mt-2 text-xs text-dim">Based on BMI 18.5–24.9. It doesn’t account for muscle, so athletes can be healthy above it.</p>
              </div>
            )}
            {([
              { value: 'lose' as const, label: 'Lose weight', sub: 'A steady calorie deficit', icon: Flame },
              { value: 'gain' as const, label: 'Gain weight', sub: 'A small surplus, ideally muscle', icon: Dumbbell },
              { value: 'maintain' as const, label: 'Stay where I am', sub: 'Eat to maintain', icon: Scale },
            ]).map((o) => <Choice key={o.value} option={o} selected={direction === o.value} onClick={() => answer(() => { setDirection(o.value); if (o.value === 'maintain') setGoalWeight(''); })} />)}
          </Question>
        )}
        {at === 'goalweight' && (
          <Question title="What’s your goal weight?" sub="So we can set a safe pace.">
            <Dial
              id="ob-goalweight" label={healthy ? 'Goal weight · the coloured part is your healthy range' : 'Goal weight'} unit={unit} value={goalWeightNum >= minW && goalWeightNum <= maxW ? goalWeightNum : null} show={goalWeight} step={unit === 'kg' ? 0.5 : 1}
              min={unit === 'kg' ? 35 : 80} max={unit === 'kg' ? 180 : 400} start={weightNum || (unit === 'kg' ? 70 : 155)} onChange={(v) => setGoalWeight(String(v))} onType={(v) => setGoalWeight(v.replace(/[^\d.,]/g, ''))} error={goalTooLow}
              zone={healthy ? [fromKg(healthy[0], unit), fromKg(healthy[1], unit)] : undefined}
            />
            {goalTooLow && minHealthyKg && (
              <p className="mt-3 rounded-2xl bg-warn/15 px-4 py-3 text-sm font-medium text-ink">
                That’s below a healthy weight for your height. The lowest goal we’ll set is {bodyW(minHealthyKg, unit)}. If you’re unsure what’s right for you, a doctor or dietitian can help.
              </p>
            )}
            {goalWeightKg && weightKg && (
              <p className="num mt-2 text-center text-[15px] font-semibold">
                {Math.abs(goalWeightKg - weightKg) < 0.5 ? 'That’s about your weight now — we’ll help you maintain.' : `${losing ? 'Lose' : 'Gain'} ${fmt(Math.abs(fromKg(goalWeightKg - weightKg, unit)), 1)} ${unit}`}
              </p>
            )}
            {goalWeightKg && weightKg && Math.abs(goalWeightKg - weightKg) >= 0.5 && (
              <div className="mt-7">
                <p className="text-center text-sm font-semibold text-silver">{losing ? 'Weight loss' : 'Weight gain'} per week</p>
                <p className="num mt-1 text-center text-[46px] font-extrabold leading-none tracking-tight">{fmt(fromKg(pace, unit), 2)} {unit}</p>
                <div className="mt-3 grid grid-cols-3 text-center text-sm font-bold">
                  {([[Turtle, 'Slow'], [Rabbit, 'Recommended'], [Zap, 'Fast']] as const).map(([Icon, l], i) => (
                    <span key={l} className={cx('flex flex-col items-center gap-1', (i === 0 && pace < 0.4) || (i === 1 && pace >= 0.4 && pace <= 0.6) || (i === 2 && pace > 0.6) ? 'text-accent' : 'text-silver')}><Icon size={28} strokeWidth={2} />{l}</span>
                  ))}
                </div>
                <input type="range" min={losing ? 0.25 : 0.1} max={losing ? 1 : 0.5} step={0.05} value={pace} onChange={(e) => { setPace(Number(e.target.value)); haptic(5); }} className="dial-range w-full" aria-label="Pace per week" />
                <div className="mt-4 text-center">
                  {losing && noDeficit(draftProfile) ? <p className="text-sm font-medium">{person.pregnant ? 'While you’re pregnant or breastfeeding' : 'Under 18'}, we don’t cut your calories. If you want to lose weight, plan it with a doctor.</p> : <>
                  <p className="text-[17px] font-bold">You should reach your goal in <span className="text-accent">{weeks && weeks > 8 ? `${Math.round(weeks / 4.3)} months` : `${weeks} weeks`}</span></p>
                  <p className="mt-1 text-sm text-silver">{heldBack ? `We don’t go below ${energy(sex === 'male' ? 1500 : 1200)} a day, so expect about ${fmt(fromKg(reached, unit), 2)} ${unit} a week.` : pace > 0.75 ? 'Fast paces are harder to stick to and can cost muscle.' : pace < 0.4 ? 'Slow and steady — easy to keep up.' : 'A balanced pace that works for most people.'}</p>
                  </>}
                </div>
              </div>
            )}
            <div className="flex-1" />
            <button onClick={() => { if (!losing && pace > 0.5) setPace(0.25); next(); }} disabled={goalTooLow} className="btn-primary mt-6 w-full">{goalWeightKg ? 'Continue' : goalTooLow ? 'Choose a higher goal' : 'Skip for now'}</button>
          </Question>
        )}
        {at === 'aim' && (
          <Question title="What would you like to accomplish?" sub="So your coach knows what matters to you.">
            {AIMS.map((o) => <Choice key={o.value} option={o} selected={aim === o.value} onClick={() => answer(() => setAim(o.value))} />)}
          </Question>
        )}
        {at === 'obstacles' && (
          <Question title="What gets in your way?" sub="Pick any. Your coach will help.">
            {OBSTACLES.map(([o, Icon]) => <Choice key={o} option={{ value: o, label: o, sub: '', icon: Icon }} multi selected={obstacles.includes(o)} onClick={() => setObstacles((cur) => (cur.includes(o) ? cur.filter((x) => x !== o) : [...cur, o]))} />)}
            <div className="flex-1" />
            <button onClick={next} className="btn-primary mt-6 w-full">{obstacles.length ? 'Continue' : 'Skip'}</button>
          </Question>
        )}
        {at === 'building' && <Building onDone={next} hasGoalWeight={!!goalWeightKg} />}
        {at === 'tryfree' && (
          <div className="flex flex-1 flex-col">
            <h1 className="text-center text-[28px] font-extrabold leading-[1.15] tracking-tight">Try Plus free<br />for 3 days</h1>
            <p className="mt-2 text-center text-[15px] text-silver">Snap a meal and see its calories and protein in seconds.</p>
            <ScanPreview />
            <div className="flex-1" />
            <p className="mt-6 flex items-center justify-center gap-2 text-[15px] font-semibold"><Check size={18} strokeWidth={3} className="text-accent" /> No payment due. No card needed.</p>
            <button onClick={() => { haptic([10, 40, 10]); setPlanChoice('free'); finish(); }} className="btn-primary mt-3 w-full">Start my free trial</button>
            <button onClick={() => { haptic(); next(); }} className="mt-2 h-12 w-full font-bold text-silver">See plans and prices</button>
            <p className="text-center text-xs text-dim">The trial starts with your first AI scan or coach message and ends on its own after 3 days. Then you’re on Free unless you choose Plus.</p>
          </div>
        )}
        {at === 'coach' && (
          <Question title="Do you work with a personal trainer or dietitian?" sub="Your plan stays yours either way — share it with them anytime.">
            {([[true, 'Yes', ThumbsUp], [false, 'No', ThumbsDown]] as const).map(([v, l, Icon]) => (
              <button key={l} onClick={() => { haptic(); setHasCoach(v); setTimeout(next, 180); }} className={cx('flex h-16 items-center gap-4 rounded-3xl px-5 text-left text-[17px] font-bold transition', hasCoach === v ? 'bg-primary text-on-primary' : 'bg-surface')} style={hasCoach === v ? undefined : { boxShadow: 'var(--shadow)' }}>
                <span className={cx('grid h-10 w-10 place-items-center rounded-full', hasCoach === v ? 'bg-on-primary/15' : 'bg-raised')}><Icon size={19} /></span>{l}
              </button>
            ))}
          </Question>
        )}
        {at === 'notify' && (
          <Question title="Stay on track with reminders" sub="A gentle nudge if you forget to log a meal. You can change this anytime.">
            <div className="card mt-2 space-y-3 p-5">
              {([[Coffee, 'Breakfast', '09:30'], [Salad, 'Lunch', '14:00'], [Soup, 'Dinner', '20:00']] as const).map(([Icon, l, t]) => (
                <div key={l} className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-full bg-accent/10 text-accent"><Icon size={19} /></span><span className="flex-1 font-bold">{l}</span><span className="num font-semibold text-silver">{t}</span></div>
              ))}
            </div>
            <div className="flex-1" />
            <button onClick={async () => { haptic(); await enableReminders(); next(); }} className="btn-primary mt-6 w-full">Allow reminders</button>
            <button onClick={next} className="mt-2 h-12 w-full font-bold text-silver">Not now</button>
          </Question>
        )}
        {at === 'plan' && (
          <div className="flex flex-1 flex-col">
            <Buddy mood="cheer" size={120} className="mx-auto" />
            <h1 className="mt-4 text-center text-[28px] font-extrabold leading-tight tracking-tight">
              {goalWeightKg && weightKg && goalDate && Math.abs(goalWeightKg - weightKg) >= 0.5
                ? <>Goal: {losing ? 'lose' : 'gain'} {fmt(Math.abs(fromKg(goalWeightKg - weightKg, unit)), 1)} {unit} by {goalDate.toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}</>
                : <>Your plan is ready{name.trim() ? `, ${name.trim()}` : ''}</>}
            </h1>
            {goalWeightKg && weightKg && goalDate && Math.abs(goalWeightKg - weightKg) >= 0.5 && (
              <div className="mt-6">
                <ProgressCurve losing={losing} label={`${bodyW(goalWeightKg, unit)}`} />
                <div className="mt-1 flex justify-between text-sm font-semibold text-silver"><span>Now</span><span>{goalDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span></div>
              </div>
            )}
            <div className="mt-8 text-center">
              <p className="text-[15px] font-semibold text-silver">Your day. Tap a number to change it.</p>
              <EditTile big icon={Flame} tone="text-ink" label="Calories" unit="kcal" value={targets?.kcal} onChange={(v) => setKcalOverride(v)} min={1200} max={8000} />
              <div className="mt-6 grid grid-cols-3 divide-x divide-line">
                <EditTile icon={Drumstick} tone="text-accent" label="Protein" unit="g" value={total} onChange={(v) => setProteinOverride(v)} min={20} max={400} />
                <EditTile icon={Wheat} tone="text-[rgb(var(--carbs-ink))]" label="Carbs" unit="g" value={targets?.carbs} />
                <EditTile icon={Droplet} tone="text-[rgb(var(--fat-ink))]" label="Fat" unit="g" value={targets?.fat} />
              </div>
              <p className="mt-3 text-sm leading-relaxed text-silver">{suggestionReason(goal ?? 'health', activity ?? 'light', suggestGramsPerKg(goal ?? 'health', activity ?? 'light', person), person)}</p>
              
            </div>
            <p className="mt-3 text-center text-xs text-dim">Calories estimated with the Mifflin–St Jeor equation. A starting point, not medical advice.</p>
            <div className="flex-1" />
            <button onClick={() => { haptic([10, 40, 10]); burst(); next(); }} className="btn-primary mt-8 w-full">I’m in!</button>
          </div>
        )}
        {at === 'plate' && (
          <Question title="What have you eaten today?" sub="Tap a food. It goes in your diary.">
            <FirstPlate kcal={targets?.kcal ?? 0} protein={total} picks={picks} setPicks={setPicks} diet={diet} dietPrefs={dietPrefs} avoid={avoid} />
            <div className="flex-1" />
            <button onClick={next} className="btn-primary mt-6 w-full">{Object.values(picks).some((n) => n > 0) ? 'Add to my diary' : 'Nothing yet, continue'}</button>
          </Question>
        )}
        {at === 'choose' && (
          <Question title="Choose your plan" sub="Start free and upgrade any time. Cancel whenever you like.">
            <div className="mb-3 flex justify-center">
              <Segmented<'monthly' | 'yearly'> value={billing} onChange={(v) => { haptic(); setBilling(v); }} options={[{ value: 'monthly', label: 'Monthly' }, { value: 'yearly', label: 'Yearly · save 58%' }]} />
            </div>
            <div className="space-y-3">
              {PLAN_CHOICES.map((p) => { const pr = p.tier === 'free' ? { price: '$0', sub: 'forever', save: 0 } : plannedPrice(p.tier, billing); return (
                <button key={p.tier} onClick={() => { haptic(); setPlanChoice(p.tier); }} className={cx('card w-full p-5 text-left transition active:scale-[.99]', planChoice === p.tier && 'ring-2 ring-ink')}>
                  <p className="flex items-baseline justify-between gap-3 text-[19px] font-extrabold"><span>{p.name}</span><span className="num">{pr.price}</span></p>
                  <p className="text-right text-[13px] text-silver">{pr.sub}</p>
                  {p.badge && <p className="mt-2 text-[14px] font-bold text-accent">{p.badge}</p>}
                  <ul className="mt-3 space-y-1.5">{p.perks.map((x) => <li key={x} className="flex items-start gap-2 text-[14px] text-silver"><Check size={16} strokeWidth={3} className="mt-0.5 shrink-0 text-accent" />{x}</li>)}</ul>
                </button>
              ); })}
            </div>
            <div className="flex-1" />
            <button
              onClick={() => {
                haptic([10, 40, 10]);
                // Paid choice: open checkout for that plan as soon as the app opens.
                if (planChoice !== 'free') navigate(`/premium?tier=${planChoice}&billing=${billing}`, { replace: true });
                finish();
              }}
              className="btn-primary mt-6 w-full"
            >
              {planChoice === 'free' ? 'Start for free' : 'Continue with Plus'}
            </button>
            {planChoice !== 'free' && (
              <button onClick={() => { haptic(); finish(); }} className="btn-ghost mt-2 w-full">Start free for now</button>
            )}
            <p className="mt-1 text-center text-xs text-dim">No card needed for Free. Upgrade any time for more AI.</p>
          </Question>
        )}
      </div>
    </div>
    </Talk.Provider>
  );
}

const Talk = createContext<[string, Mood] | null>(null);

function Question({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  const talk = useContext(Talk);
  return (
    <div className="flex flex-1 flex-col">
      {talk && (
        <div className="mb-5 flex items-center gap-3">
          <Buddy mood={talk[1]} size={92} />
          <p className="relative rounded-[22px] bg-accent/10 px-4 py-3 text-[16px] font-semibold leading-snug text-ink before:absolute before:-left-1.5 before:top-1/2 before:h-4 before:w-4 before:-translate-y-1/2 before:rotate-45 before:rounded-[4px] before:bg-[inherit]" style={{ background: 'color-mix(in srgb, rgb(var(--accent)) 11%, rgb(var(--bg)))' }} data-testid="buddy-says">{talk[0]}</p>
        </div>
      )}
      <h1 className="text-[27px] font-extrabold leading-[1.15] tracking-tight">{title}</h1>
      {sub && <p className="mt-1.5 text-[15px] text-silver">{sub}</p>}
      <div className="mt-5 flex flex-1 flex-col gap-2.5">{children}</div>
    </div>
  );
}

/** Round = the one you picked; square = one of several. */
const Tick = ({ square, small }: { square?: boolean; small?: boolean }) => <span className={cx('grid shrink-0 place-items-center bg-accent text-white', small ? 'h-5 w-5' : 'h-6 w-6', square ? 'rounded-[7px]' : 'rounded-full')}><Check size={small ? 12 : 14} strokeWidth={3.5} /></span>;
const Next = () => <>Next <ArrowRight size={19} /></>;

function Choice<T>({ option, selected, onClick, multi }: { option: Option<T>; selected: boolean; onClick: () => void; multi?: boolean; radio?: boolean }) {
  const Icon = option.icon;
  return (
    <button
      onClick={() => { haptic(); onClick(); }}
      aria-pressed={selected}
      className={cx('flex min-h-[58px] w-full items-center gap-4 rounded-full px-6 text-left transition-colors duration-150 active:scale-[.985]', selected ? 'bg-accent/[.13] text-ink ring-2 ring-inset ring-accent' : 'bg-raised text-ink')}
    >
      {Icon && <Icon size={22} className="shrink-0 text-accent" />}
      <span className="flex-1 text-[16px] font-semibold leading-snug">{option.label}</span>
      {selected && <Tick square={multi} />}
    </button>
  );
}

function Welcome({ signedIn, email, onStart }: { signedIn: boolean; email?: string; onStart: () => void }) {
  // Back on the "check your email" screen after a reload (e.g. while they opened their email).
  const [mode, setMode] = useState<'choose' | 'signup' | 'login' | 'phone' | 'code'>(() => { const d = getAuthDraft(); if (d) return d.signup ? 'signup' : 'login'; return new URLSearchParams(location.search).get('login') === '1' ? 'login' : 'choose'; });
  useEffect(() => { if (signedIn) { setAuthDraft(null); setPending(null); } }, [signedIn]);
  // Default to the phone's region (e.g. en-GB → United Kingdom), else the United Kingdom.
  const [dialLabel, setDialLabel] = useState(() => {
    const region = (navigator.language.split('-')[1] ?? '').toUpperCase();
    const i = COUNTRY_DATA.findIndex(([iso]) => iso === region);
    return DIAL_CODES[i >= 0 ? i : COUNTRY_DATA.findIndex(([iso]) => iso === 'GB')][0];
  });
  const dial = DIAL_CODES.find(([l]) => l === dialLabel)?.[1] ?? '+44';
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const fullPhone = toE164(dial, phone);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const run = async (fn: () => Promise<void>, after?: () => void) => {
    setErr('');
    setBusy(true);
    try {
      await fn();
      after?.();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative mx-auto flex min-h-dvh max-w-lg flex-col px-5 pb-8">
      <div className="pt-safe mt-10 flex items-center gap-3 animate-fade-up">
        <Logo size={44} />
        <BrandName className="text-lg" />
      </div>
      <h1 className="mt-12 animate-fade-up text-[44px] font-extrabold leading-[1.02] tracking-tight">
        Weigh it.<br />Snap it.<br /><span className="text-accent">Hit your number.</span>
      </h1>
      <p className="mt-4 max-w-sm text-[15px] text-silver">Calories, protein, carbs, vitamins — tracked by weight, with foods from around the world. Raw and cooked kept separate.</p>
      {/* Grows on tall screens; on short ones still keeps a clear gap above the sign-in buttons. */}
      <div className="grid min-h-8 flex-1 place-items-center"><Buddy mood="hello" size={168} className={mode === 'choose' || signedIn ? '[@media(max-height:800px)]:hidden' : 'hidden'} /></div>

      {err && <p className="mb-3 rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">{err}</p>}

      {signedIn ? (
        <>
          <p className="mb-3 text-center text-sm text-silver">Signed in as {email}</p>
          <button onClick={onStart} className="btn-primary w-full">Set up my goal</button>
        </>
      ) : !accountsEnabled ? (
        <>
          <button onClick={onStart} className="btn-primary w-full">Get started</button>
          <p className="mt-4 text-center text-xs text-silver">Your data stays on this device. Export a backup any time from Profile.</p>
        </>
      ) : mode === 'signup' || mode === 'login' ? (
        <EmailAuth key={mode} start={mode} onPreview={onStart} onBack={() => { setAuthDraft(null); setMode('choose'); }} />
      ) : mode === 'phone' ? (
        <div className="grid gap-2">
          <div className="flex gap-2">
            <select value={dialLabel} onChange={(e) => setDialLabel(e.target.value)} className="field !w-28 shrink-0 !px-2 text-sm" aria-label="Country code">
              {DIAL_CODES.map(([label, c]) => <option key={label} value={label}>{label} {c}</option>)}
            </select>
            <input type="tel" inputMode="tel" autoComplete="tel-national" className="field flex-1" placeholder="Phone number" value={phone} onChange={(e) => setPhone(e.target.value)} />
          </div>
          <button disabled={busy || fullPhone.replace(/\D/g, '').length < 8} onClick={() => run(() => sendPhoneCode(fullPhone), () => setMode('code'))} className="btn-primary">
            {busy && <Loader2 size={18} className="animate-spin" />} Text me a code
          </button>
          <p className="text-center text-xs text-dim">We’ll send a 6-digit code to {fullPhone}. Standard SMS rates may apply.</p>
          <button onClick={() => setMode('choose')} className="text-sm font-semibold text-silver">Back</button>
        </div>
      ) : mode === 'code' ? (
        <div className="grid gap-2">
          <p className="text-center text-sm text-silver">Enter the code sent to {fullPhone}</p>
          <input inputMode="numeric" autoComplete="one-time-code" maxLength={6} className="field text-center text-2xl font-semibold tracking-[0.4em]" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} placeholder="••••••" />
          <button disabled={busy || code.length < 6} onClick={() => run(() => verifyPhoneCode(fullPhone, code))} className="btn-primary">
            {busy && <Loader2 size={18} className="animate-spin" />} Verify
          </button>
          <button onClick={() => run(() => sendPhoneCode(fullPhone))} className="text-sm font-semibold text-silver">Send a new code</button>
        </div>
      ) : (
        <div className="grid gap-2.5">
          <QuickSignIn onError={setErr} disabled={busy} />
          <p className="-mt-1 text-center text-[13px] text-dim">By continuing you agree to the <a href="/terms" target="_blank" className="font-semibold underline">Terms</a> and <a href="/privacy" target="_blank" className="font-semibold underline">Privacy Policy</a> and <a href="/refunds" target="_blank" className="font-semibold underline">Refund Policy</a>. General wellness guidance, not medical advice.</p>
          {import.meta.env.VITE_PHONE_SIGNIN === 'on' && (
            <button onClick={() => setMode('phone')} className="btn bg-surface text-ink" style={{ boxShadow: 'var(--shadow)' }}>
              <Phone size={18} /> Continue with phone
            </button>
          )}
          <button onClick={() => setMode('signup')} className="btn-primary">
            <Mail size={18} /> Create account with email
          </button>
          <p className="text-center text-[15px] text-silver">Already have an account? <button onClick={() => setMode('login')} className="font-semibold text-accent">Log in</button></p>
          <p className="text-center text-xs text-dim">An account saves your data so you can use it on any phone.</p>
          <p className="mb-2 text-center text-[13px] text-silver">Free to start, no card. Plus is $8.99/mo, or save 58% yearly · <a href="/premium" className="font-semibold text-accent underline">See what’s included</a></p>
        </div>
      )}
    </div>
  );
}


/**
 * Turn on meal reminders from onboarding. The reminders are switched on in the app either
 * way (they show in the bell); the phone asks once for permission to send them as alerts.
 */
async function enableReminders() {
  const st = useStore.getState();
  const current = st.settings.reminders ?? DEFAULT_REMINDERS;
  st.updateSettings({ reminders: { ...current, enabled: true } });
  try {
    if (!('Notification' in window)) { toast('Reminders on'); return; }
    const perm = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission();
    toast(perm === 'granted' ? 'Meal reminders on' : 'Reminders on in the app. To get phone alerts, allow notifications in your settings.');
  } catch { /* not supported */ }
}

/** Simple eased curve from now to the goal (illustrative, not a prediction). */
function ProgressCurve({ losing, label }: { losing: boolean; label: string }) {
  const d = losing ? 'M10,18 C 90,18 120,30 160,62 S 240,104 290,104' : 'M10,104 C 90,104 120,92 160,60 S 240,18 290,18';
  const end = losing ? 104 : 18;
  return (
    <svg viewBox="0 0 300 120" className="mt-3 w-full">
      <defs><linearGradient id="pc" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="rgb(var(--accent))" stopOpacity="0.25" /><stop offset="1" stopColor="rgb(var(--accent))" stopOpacity="0" /></linearGradient></defs>
      <path d={`${d} L290,118 L10,118 Z`} fill="url(#pc)" />
      <path d={d} fill="none" stroke="rgb(var(--ink))" strokeWidth="3" strokeLinecap="round" className="animate-[dash_1.2s_ease-out_both]" style={{ strokeDasharray: 400, strokeDashoffset: 0 }} />
      <circle cx="10" cy={losing ? 18 : 104} r="6" fill="rgb(var(--surface))" stroke="rgb(var(--ink))" strokeWidth="3" />
      <circle cx="290" cy={end} r="6" fill="rgb(var(--surface))" stroke="rgb(var(--accent))" strokeWidth="3" />
      <g transform={`translate(${222},${losing ? end - 40 : end + 14})`}>
        <rect width="70" height="26" rx="13" fill="rgb(var(--primary))" />
        <text x="35" y="17.5" textAnchor="middle" fontSize="12" fontWeight="700" fill="rgb(var(--on-primary))">{label}</text>
      </g>
    </svg>
  );
}

/** Number tile that can be tapped to edit. */
function EditTile({ icon: Icon, tone, label, unit, value, onChange, min = 0, max = 10000, big }: { icon: typeof Flame; tone: string; label: string; unit: string; value?: number; onChange?: (v: number) => void; min?: number; max?: number; big?: boolean }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  return (
    <div className={cx('flex flex-col items-center', big && 'mt-4')}>
      <Icon size={big ? 26 : 20} strokeWidth={2.2} className={tone} aria-hidden />
      <div className="w-full">
        {editing && onChange ? (
          <input
            autoFocus inputMode="numeric" value={draft} onChange={(e) => setDraft(e.target.value.replace(/\D/g, ''))}
            onBlur={() => { const n = Number(draft); if (n >= min && n <= max) onChange(n); setEditing(false); }}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            className={cx('num w-full bg-transparent text-center font-extrabold outline-none', big ? 'text-[56px] leading-tight' : 'text-[26px]')}
          />
        ) : (
          <button onClick={() => { if (!onChange) return; setDraft(value ? String(Math.round(value)) : ''); setEditing(true); haptic(); }} className={cx('num mx-auto block whitespace-nowrap font-extrabold tracking-tight', big ? 'text-[56px] leading-tight' : 'mt-1 text-[26px]')}>
            {value == null ? '—' : `${fmt(value)}${unit === 'g' ? 'g' : ''}`}{onChange && <Pencil size={big ? 16 : 12} className="ml-1 inline align-middle text-dim" />}
          </button>
        )}
        <p className="text-center text-sm font-semibold text-silver">{unit === 'kcal' ? 'calories a day' : label}</p>
      </div>
    </div>
  );
}

/** "Setting up your plan": a short progress screen while the targets are worked out (they're instant; this shows what goes into them). */
function Building({ onDone, hasGoalWeight }: { onDone: () => void; hasGoalWeight: boolean }) {
  const [pct, setPct] = useState(0);
  const steps = ['Estimating your daily energy (Mifflin–St Jeor)…', 'Adding your activity level…', hasGoalWeight ? 'Setting a safe pace to your goal weight…' : 'Keeping your weight steady…', 'Setting protein from your weight and goals…', 'Splitting carbs and fat…', 'Choosing foods from your cuisines…'];
  const items = ['Calories', 'Protein', 'Carbs', 'Fat', 'Water'];
  useEffect(() => {
    const t = setInterval(() => setPct((p) => { const n = Math.min(100, p + 2); if (n === 100) clearInterval(t); return n; }), 30);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (pct === 100) { haptic([10, 40, 10]); const t = setTimeout(onDone, 500); return () => clearTimeout(t); } }, [pct]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="flex flex-1 flex-col items-center justify-center text-center" role="status" aria-live="polite">
      <Buddy mood={pct === 100 ? 'cheer' : 'think'} size={150} />
      <p className="num mt-4 text-[56px] font-extrabold leading-none tracking-tight">{pct}%</p>
      <h1 className="mt-3 text-[26px] font-extrabold leading-tight tracking-tight">Making your plan</h1>
      <div className="mt-6 h-2.5 w-full overflow-hidden rounded-full bg-line"><div className="h-full rounded-full bg-gradient-to-r from-accent/60 to-accent transition-[width] duration-100" style={{ width: `${pct}%` }} /></div>
      <p className="mt-4 h-5 text-[15px] text-silver">{steps[Math.min(steps.length - 1, Math.floor((pct / 100) * steps.length))]}</p>
      <div className="mt-7 w-full px-3 text-left">
        <ul className="mt-2 space-y-2.5">
          {items.map((x, i) => { const done = pct >= ((i + 1) / items.length) * 100 - 1; return (
            <li key={x} className="flex items-center justify-between text-[17px]"><span>· {x}</span>{done ? <span className="grid h-6 w-6 place-items-center rounded-full bg-ink text-bg"><Check size={14} strokeWidth={3} /></span> : <Loader2 size={18} className="animate-spin text-dim" />}</li>
          ); })}
        </ul>
      </div>
      <button onClick={onDone} className="mt-4 text-sm font-semibold text-silver">Skip</button>
    </div>
  );
}

/** An example scan inside a phone frame. The numbers are real database values for these foods and weights. */
function ScanPreview() {
  const { db } = useFoodDb();
  const plate = db ? ([['chicken breast grilled', 150], ['rice white boiled', 180], ['salad mixed', 80]] as const).map(([q, g]) => ({ food: searchFoods(q, { limit: 1 })[0], g })).filter((x) => x.food) : [];
  const t = plate.reduce((a, { food, g }) => ({ kcal: a.kcal + ((food.per100.kcal ?? 0) * g) / 100, protein: a.protein + (food.per100.protein * g) / 100, carbs: a.carbs + ((food.per100.carbs ?? 0) * g) / 100, fat: a.fat + ((food.per100.fat ?? 0) * g) / 100 }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
  return (
    <div className="mx-auto mt-6 w-[250px] rounded-[38px] border-[7px] border-ink bg-surface p-2.5 shadow-xl animate-fade-up" aria-label="Example scan">
      <div className="grid h-[130px] place-items-center rounded-3xl bg-raised">
        <div className="flex -space-x-3">{['Chicken breast, grilled', 'Rice, white, cooked', 'Salad, mixed'].map((n) => <FoodVisual key={n} name={n} size={76} className="!rounded-full ring-4 ring-raised" />)}</div>
      </div>
      <div className="px-1.5 pb-2 pt-3">
        <p className="text-[12px] font-semibold text-silver">Example</p>
        <p className="text-[14px] font-extrabold leading-tight">Grilled chicken with rice and salad</p>
        <div className="mt-2 grid grid-cols-2 gap-1.5">
          {([['Calories', energy(t.kcal), Flame], ['Carbs', `${fmt(t.carbs)}g`, Wheat], ['Protein', `${fmt(t.protein)}g`, Drumstick], ['Fat', `${fmt(t.fat)}g`, Droplet]] as const).map(([l, v, Icon]) => (
            <div key={l} className="flex items-center gap-1.5 rounded-xl bg-raised px-2 py-1.5"><Icon size={13} className="text-silver" /><span><span className="block text-[12px] text-silver">{l}</span><span className="num block text-[13px] font-bold">{db ? v : '…'}</span></span></div>
          ))}
        </div>
        <div className="mt-2 flex gap-1.5"><span className="flex-1 rounded-full border border-line py-1.5 text-center text-[12px] font-semibold">Fix results</span><span className="flex-1 rounded-full bg-ink py-1.5 text-center text-[12px] font-semibold text-bg">Done</span></div>
      </div>
    </div>
  );
}
