import { aiAllowed } from '@/lib/aiOk';
import { energy } from '@/lib/show';
import { EXERCISES, activityName, burnedKcal, completedActivities, type SaidExercise } from '@/lib/exercise';
import { dietForAi } from '@/lib/goals';
import { crisisReply } from '@/lib/safety';
import { utter } from '@/lib/voice';
import { FoodVisual } from '@/components/FoodIcon';
import { goalsForCoach } from '@/lib/myGoals';
import { archiveChat, findChats, pastChats, removeChat, renameChat, type PastChat } from '@/lib/chats';
import { activeOf, askedDay, daysOf } from '@/lib/planShelf';
import { refreshMeals } from '@/lib/planPlaces';
import { KIND_NAME, savedAsk, savedItems } from '@/lib/savedItems';
import { mealLabel } from '@/lib/meals';
import { makeItem } from '@/lib/grocery';
import { useAddToGrocery } from '@/components/grocery/AddToGrocery';
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowUp, Bookmark, ChevronRight, FolderOpen, History, ImagePlus, Mic, Pencil, SquarePen, Trash2, Volume2, VolumeX, X } from 'lucide-react';
import { CoachHelp, CoachSnapshot, saveRecommendation } from '@/components/CoachHome';
import { ActivitySummary } from '@/components/Movement';
import { SR, type Recognizer } from '@/components/VoiceSheet';
import { useFreePro } from '@/lib/perks';
import { blobToBase64, resizeImage } from '@/lib/photos';
import { aiHeaders, isPremiumActive } from '@/lib/premium';
import { listsMeal } from '@/lib/coachMeal';
import { CoachCookedCard, CoachLogCard, greetingReply, remainingAnswer, saysCooked, wantsToLog } from '@/components/CoachLog';
import { SignInButtons } from '@/components/SignIn';
import { accountsEnabled, useSession } from '@/lib/account';
import { useStore } from '@/store/useStore';
import { useDay, useDayTargets, useFoodDb } from '@/lib/hooks';
import { AllergyMention, useAvoid } from '@/components/Allergy';
import { GuideMention } from '@/components/Wellness';
import { allergensIn, avoidSet, foodAllergens } from '@/lib/allergens';
import { isAlcoholic } from '@/lib/alcohol';
import { confidentMatch, splitName } from '@/lib/foods';
import { nutrientsFor } from '@/lib/nutrition';
import { todayKey, addDays } from '@/lib/dates';
import type { CoachContext, CoachFood, CoachReply, ChatTurn, ProfileUpdate } from '@/lib/coach';
import { partialReply } from '@/lib/coach';
import { ironForCoach } from '@/lib/iron';
import { pantryForCoach } from '@/lib/leftovers';
import { focusForCoach } from '@/lib/focus';
import { cycleForCoach } from '@/lib/cycle';
import { sumEntries } from '@/lib/nutrition';
import { ALL_KEYS, NUTRIENTS, type ExtraKey } from '@/lib/nutrients';
import { fmtAmount } from '@/components/Nutrients';
const st0 = () => useStore.getState();
import type { Food } from '@/lib/types';
import { FoodSheet } from '@/components/FoodSheet';
import { Segmented, Sheet, cx, fmt } from '@/components/ui';
import { PlanView, editPlanAI } from '@/components/PlanView';
import { planChanges, wantsPlanEdit, type DayPlan } from '@/lib/plan';
import { napHours } from '@/lib/sleep';
import { haptic, toast } from '@/components/fx';

interface Msg extends ChatTurn { logText?: string; cookedText?: string; activities?: SaidExercise[]; streaming?: boolean; updates?: ProfileUpdate[]; applied?: boolean; foods?: CoachFood[]; error?: boolean; links?: { title: string; sub: string; to: string }[]; planEdit?: { id: string; day?: number; before: DayPlan; changes: string[]; undone?: boolean }; premium?: boolean; signIn?: boolean; thumb?: string; fromPhoto?: boolean }
interface Pending { data: string; mediaType: 'image/jpeg'; thumb: string }

/** Apply changes the person confirmed in the chat to their profile. */
function applyUpdates(updates: ProfileUpdate[]) {
  const st = useStore.getState();
  const p = st.profile;
  if (!p) return;
  const num = (v: string) => Number(v.replace(/[^\d.]/g, ''));
  const add = (list: string[] | undefined, v: string) => (list?.some((x) => x.toLowerCase() === v.toLowerCase()) ? list : [...(list ?? []), v]);
  const next = { ...p };
  for (const u of updates) {
    if (u.field === 'calorieGoal') { next.calorieMode = 'fixed'; next.calorieGoal = Math.round(num(u.value)); }
    else if (u.field === 'proteinGoal') { next.goalMode = 'fixed'; next.goalGrams = Math.round(num(u.value)); }
    else if (u.field === 'goalWeightKg') next.goalWeightKg = Math.round(num(u.value) * 10) / 10;
    else if (u.field === 'avoidAdd') next.avoid = add(next.avoid, u.value);
    else if (u.field === 'cuisinesAdd') next.cuisines = add(next.cuisines, u.value);
    else if (u.field === 'dietPrefsAdd') next.dietPrefs = add(next.dietPrefs, u.value);
    else if (u.field === 'obstaclesAdd') next.obstacles = add(next.obstacles, u.value);
    else if (u.field === 'trainingAdd') next.training = add(next.training, u.value);
  }
  st.saveProfile(next);
  toast('Profile updated');
}

const PHOTO_PROMPT = 'What’s in this photo, and how does it fit my goals?';

async function preparePhoto(file: File): Promise<Pending> {
  const big = await resizeImage(file, 1280);
  const small = await resizeImage(file, 240);
  return { data: await blobToBase64(big), mediaType: 'image/jpeg', thumb: `data:image/jpeg;base64,${await blobToBase64(small)}` };
}

const STORE_KEY = 'provora-coach';
const CHAT_ID = 'nutivili-coach-chat-id';
const load = (): Msg[] => {
  try { return JSON.parse(localStorage.getItem(STORE_KEY) ?? '[]') as Msg[]; } catch { return []; }
};
const save = (m: Msg[]) => {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(m.slice(-40))); } catch { /* storage unavailable */ }
};


/** Everything the AI needs to know about the person and their day. */
export function useCoachContext(): CoachContext {
  const profile = useStore((s) => s.profile);
  const { entries, totals, goal } = useDay(todayKey());
  const targets = useDayTargets(todayKey(), goal);
  const allEntries = useStore((s) => s.entries);
  const weights = useStore((s) => s.weights);
  const extra = useMemo(() => {
    const from = addDays(todayKey(), -7);
    const week = allEntries.filter((e) => e.date > from);
    const counts = new Map<string, number>();
    for (const e of week) { const n = splitName(e.food.name).title.split(',')[0]; counts.set(n, (counts.get(n) ?? 0) + 1); }
    const recentFoods = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20).map(([n, c]) => (c > 1 ? `${n} ×${c}` : n));
    const progress: string[] = [`Logged food on ${new Set(week.map((e) => e.date)).size} of the last 7 days.`];
    // The goals they've chosen, so advice fits what they're working towards.
    for (const g of goalsForCoach()) progress.push(`Goal — ${g}`);
    { const day = sumEntries(st0().entries.filter((e) => e.date === todayKey() && !e.planned)); progress.push(...ironForCoach(st0().profile, day.iron, day.incomplete.iron)); }
    progress.unshift(...focusForCoach(st0().profile));
    { // The nutrients they chose to track, with today's amounts so advice can focus on them.
      const pri = (st0().settings.priorityNutrients?.length ? st0().settings.priorityNutrients : st0().settings.homeNutrients) ?? [];
      const day = sumEntries(st0().entries.filter((e) => e.date === todayKey() && !e.planned));
      const parts = pri.map((k) => (ALL_KEYS as readonly string[]).includes(k) ? `${NUTRIENTS[k as ExtraKey].label} ${fmtAmount(day[k as ExtraKey], NUTRIENTS[k as ExtraKey].unit)}${day.incomplete[k as ExtraKey] ? ' (some foods have no value)' : ''}` : ['protein', 'carbs', 'fat', 'fiber', 'kcal'].includes(k) ? k : null).filter(Boolean);
      if (parts.length) progress.push(`Nutrients they track most (today so far): ${parts.join(', ')}.`);
    }
    { // What's planned but not eaten yet, so advice builds on the plan instead of against it.
      const soon = [0, 1, 2].map((i) => addDays(todayKey(), i)), plan = allEntries.filter((e) => e.planned && !e.skipped && soon.includes(e.date));
      if (plan.length) progress.push(`Planned, not eaten yet: ${soon.map((d, i) => { const l = plan.filter((e) => e.date === d); return l.length ? `${['today', 'tomorrow', 'the day after'][i]}: ${l.slice(0, 8).map((e) => `${splitName(e.food.name).title} ${Math.round(e.grams)} g (${mealLabel(e.meal).toLowerCase()})`).join(', ')}` : ''; }).filter(Boolean).join('; ')}.`);
    }
    progress.push(...pantryForCoach(st0().pantry, todayKey()));
    progress.push(...cycleForCoach(st0().settings.cycle, todayKey()));
    const mean = (a: string, b: string) => { const v = weights.filter((w) => w.date > a && w.date <= b).map((w) => w.kg); return v.length ? v.reduce((s, n) => s + n, 0) / v.length : null; };
    const now = mean(from, todayKey()), prev = mean(addDays(todayKey(), -14), from);
    const st = useStore.getState();
    const trained = st.exercises.filter((x) => x.date > from);
    if (trained.length) progress.push(`${trained.length} workout${trained.length > 1 ? 's' : ''} in the last 7 days (${trained.reduce((s, x) => s + x.minutes, 0)} minutes)${trained.some((x) => x.date === todayKey()) ? ', including one today — recovery food and protein matter today' : ''}.`);
    else progress.push('No workouts logged in the last 7 days.');
    if (now != null) progress.push(`7-day average weight ${now.toFixed(1)} kg${prev != null ? ` (${now - prev >= 0 ? '+' : ''}${(now - prev).toFixed(1)} kg vs the week before)` : ''}.`);
    if (weights.length >= 2) { const first = weights[0], last = weights[weights.length - 1]; progress.push(`Since they started weighing in (${first.date}): ${first.kg} kg → ${last.kg} kg.`); }
    { const sw = st0().profile?.startWeightKg; if (sw != null && weights.length) progress.push(`Starting weight they set: ${sw} kg (latest ${weights[weights.length - 1].kg} kg).`); }
    // Body measurements: latest per site and change since the first.
    const sites = new Map<string, { first: number; last: number }>();
    for (const m of [...(st.measurements ?? [])].sort((a, b) => a.date.localeCompare(b.date))) { const c = sites.get(m.site); sites.set(m.site, { first: c?.first ?? m.cm, last: m.cm }); }
    if (sites.size) progress.push(`Measurements: ${[...sites.entries()].map(([k, v]) => `${k} ${v.last} cm (${v.last - v.first >= 0 ? '+' : ''}${(v.last - v.first).toFixed(1)})`).join(', ')}.`);
    // Workout days vs rest days over 4 weeks (logged days only).
    const from28 = addDays(todayKey(), -28);
    const days = new Map<string, number>();
    for (const e of allEntries) if (e.date > from28 && !e.planned) days.set(e.date, (days.get(e.date) ?? 0) + (e.food.per100.kcal ?? 0) * e.grams / 100);
    const tdays = new Set(st.exercises.filter((x) => x.date > from28).map((x) => x.date));
    const avg = (xs: number[]) => (xs.length ? Math.round(xs.reduce((a, b) => a + b, 0) / xs.length) : null);
    const a = avg([...days.entries()].filter(([d]) => tdays.has(d)).map(([, k]) => k)), r = avg([...days.entries()].filter(([d]) => !tdays.has(d)).map(([, k]) => k));
    if (a != null && r != null) progress.push(`Last 4 weeks: about ${a} kcal on workout days vs ${r} kcal on rest days (logged days only).`);
    // Workout preferences and the latest live workout, so chat, workouts, recipes and plans all know them.
    try {
      const wp = JSON.parse(localStorage.getItem('nutivili-workout-prefs') ?? 'null') as { daysPerWeek?: number; minutes?: number; place?: string; level?: string; focus?: string } | null;
      if (wp?.daysPerWeek) progress.push(`Workout preferences: ${wp.daysPerWeek} days a week, ${wp.minutes} min, ${wp.place}, ${wp.level}${wp.focus ? `; notes: ${wp.focus.slice(0, 120)}` : ''}.`);
    } catch { /* none */ }
    // The person's whole recent history, so the coach answers from facts, not guesses.
    // Facts = what they logged; "~" = an estimate; anything not logged is said to be missing.
    const from30 = addDays(todayKey(), -30);
    const fdays = new Map<string, { k: number; p: number }>();
    for (const e of allEntries) if (e.date > from30 && !e.planned) { const d = fdays.get(e.date) ?? { k: 0, p: 0 }; d.k += ((e.food.per100.kcal ?? 0) * e.grams) / 100; d.p += (e.food.per100.protein * e.grams) / 100; fdays.set(e.date, d); }
    if (fdays.size) { const v = [...fdays.values()]; progress.push(`Last 30 days (fact): food logged on ${fdays.size} days, averaging ${Math.round(v.reduce((a, x) => a + x.k, 0) / v.length)} kcal and ${Math.round(v.reduce((a, x) => a + x.p, 0) / v.length)} g protein on those days; the other ${30 - fdays.size} days have no food logged (missing, not zero).`); }
    const wat = Object.entries(st.water ?? {}).filter(([d, ml]) => d > addDays(todayKey(), -7) && ml > 0);
    progress.push(wat.length ? `Water, last 7 days: logged on ${wat.length} days, average ${(wat.reduce((a, [, ml]) => a + ml, 0) / wat.length / 1000).toFixed(1)} L; today ${((st.water?.[todayKey()] ?? 0) / 1000).toFixed(2)} L.` : 'Water: not logged in the last 7 days.');
    const sl = Object.entries(st.sleep ?? {}).filter(([d, x]) => d > addDays(todayKey(), -7) && x.hours > 0);
    const lastNight = st.sleep?.[todayKey()];
    progress.push(sl.length ? `Sleep, last 7 days: ${sl.length} nights logged, average ${(sl.reduce((a, [, x]) => a + x.hours, 0) / sl.length).toFixed(1)} h${lastNight?.hours ? `; last night ${lastNight.hours} h${lastNight.quality ? `, felt ${lastNight.quality}` : ''}` : ''}.` : 'Sleep: not logged in the last 7 days.');
    if (napHours(lastNight)) progress.push(`Naps today: ${Math.round(napHours(lastNight) * 60)} minutes.`);
    const stp = Object.entries(st.steps ?? {}).filter(([d]) => d > addDays(todayKey(), -7));
    if (stp.length) progress.push(`Steps, last 7 days: ${stp.length} days logged, average ${Math.round(stp.reduce((a, [, x]) => a + x.steps, 0) / stp.length)} a day${st.steps?.[todayKey()] ? `; today ${st.steps[todayKey()].steps}` : ''}.`);
    const acts = st.exercises.filter((x) => x.date > addDays(todayKey(), -14)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);
    if (acts.length) progress.push(`Activities, last 14 days: ${acts.map((x) => `${x.date} ${activityName(x)} ${x.minutes} min${x.km ? ` ${x.km} km` : ''} (${x.manual ? '' : '~'}${Math.round(x.kcal)} kcal)`).join('; ')}.`);
    const lastLog = useStore.getState().workoutLogs.at(-1);
    if (lastLog) progress.push(`Last workout (${lastLog.date}): ${lastLog.name}, ${lastLog.minutes} min — ${lastLog.exercises.slice(0, 5).map((e) => e.name).join(', ')}.`);
    return { recentFoods, progress };
  }, [allEntries, weights]);
  return useMemo<CoachContext>(() => {
    const t = targets;
    return {
      name: profile?.name || undefined,
      goals: profile?.goals ?? (profile?.goal ? [profile.goal] : undefined),
      activity: profile?.activity, diet: dietForAi(profile?.diet, profile?.dietPrefs), country: profile?.country, cuisines: profile?.cuisines, avoid: avoidSet(profile),
      obstacles: profile?.obstacles, aim: profile?.aim, training: profile?.training, weightKg: profile?.bodyWeightKg ?? undefined, goalWeightKg: profile?.goalWeightKg,
      age: profile?.age, sex: profile?.sex, pregnant: profile?.pregnant,
      targets: { kcal: t?.kcal, protein: goal || undefined, carbs: t?.carbs, fat: t?.fat, fiber: t?.fiber },
      today: { kcal: totals.kcal, protein: totals.protein, carbs: totals.carbs, fat: totals.fat, fiber: totals.fiber, sugar: totals.sugar, sodiumMg: totals.sodium },
      ...extra,
      eatenToday: entries.filter((e) => !e.planned).map((e) => `${splitName(e.food.name).title} (${Math.round(e.grams)} g, ${mealLabel(e.meal).toLowerCase()})`),
      localTime: new Date().toLocaleString(undefined, { weekday: 'long', hour: '2-digit', minute: '2-digit' }),
    };
  }, [profile, goal, targets, totals, entries, extra]);
}

export default function Coach() {
  type View = 'chat' | 'plan' | 'workouts';
  const [params, setParams] = useSearchParams();
  const raw = params.get('view');
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const paid = useStore((s) => isPremiumActive(s.premium) || s.serverTier === 'pro' || s.serverTier === 'plus');
  const freePro = useFreePro().on;
  if (raw === 'recipe') return <Navigate to="/recipes?tab=ai" replace />;
  const view: View = raw === 'plan' ? 'plan' : raw === 'workouts' || raw === 'workout' ? 'workouts' : 'chat';
  const setView = (v: View) => { const next = new URLSearchParams(); if (v !== 'chat') next.set('view', v); setParams(next, { replace: true }); };
  return (
    <div className="animate-fade-up">
      <header className="pt-safe flex items-center gap-2 pb-4">
        <h1 className="tab-title min-w-0 flex-1">Coach {!(paid || freePro) && <span className="ml-1 inline-block rounded-full bg-accent/15 px-2 py-0.5 align-middle text-[12px] font-bold tracking-wide text-accent">PLUS</span>}</h1>
        <span ref={setSlot} className="flex items-center gap-2" />
        <Link to="/my-plans" onClick={() => haptic()} className="chip !h-11 shrink-0 !bg-surface !px-3.5" data-testid="my-plans-btn" aria-label="My Plans & Saved"><FolderOpen size={16} /> <span className="roomy">Saved</span></Link>
      </header>
      <div className="mb-4"><Segmented full value={view} onChange={(v) => { haptic(); setView(v); }} options={[{ value: 'chat', label: 'Chat' }, { value: 'plan', label: 'Meal Plans' }, { value: 'workouts', label: 'Workouts' }]} /></div>
      {view === 'chat' ? <Chat header={slot} /> : view === 'plan' ? <MealPlans key={`${params.get('sub') ?? ''}:${params.get('open') ?? ''}:${params.get('do') ?? ''}`} /> : <CoachWorkouts key={`${params.get('open') ?? ''}:${params.get('new') ?? ''}`} />}
    </div>
  );
}

/** Workouts inside Coach: the AI training plan, today's activity, and the full Exercise page one tap away. */
function CoachWorkouts() {
  return (
    <div className="space-y-4 pb-6">
      <Suspense fallback={null}><WorkoutViewLazy aiOnly /></Suspense>
      <ActivitySummary date={todayKey()} />
      <Link to="/train" className="card flex items-center justify-between p-4 text-[15px] font-semibold" data-testid="coach-open-exercise">Exercise library, routines and history <ChevronRight size={18} className="text-silver" /></Link>
    </div>
  );
}
const WorkoutViewLazy = lazy(() => import('@/components/WorkoutView').then((m) => ({ default: m.WorkoutView })));

/** The conversation. Its history and new-chat buttons sit in the page header (`header`). */
function Chat({ header }: { header: HTMLElement | null }) {
  const session = useSession();
  // Which conversation this is: every chat is kept under Past chats, so "New chat" loses nothing.
  const wanted = new URLSearchParams(location.search).get('chat');
  const [chatId, setChatIdState] = useState<string>(() => wanted ?? localStorage.getItem(CHAT_ID) ?? crypto.randomUUID());
  const setChatId = (id: string) => { setChatIdState(id); try { localStorage.setItem(CHAT_ID, id); } catch { /* storage blocked */ } };
  const [msgs, setMsgs] = useState<Msg[]>(() => (wanted ? pastChats<Msg>().find((c) => c.id === wanted)?.msgs ?? load() : load()));
  const [showPast, setShowPast] = useState(false);
  const [text, setText] = useState(() => new URLSearchParams(location.search).get('ask') ?? '');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<Pending | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState<{ food: Food; grams?: number; photo?: boolean; plan?: boolean } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  // Voice: anyone can speak a question; Plus members can have the coach answer out loud.
  const paid = useStore((s) => isPremiumActive(s.premium) || s.serverTier === 'pro' || s.serverTier === 'plus');
  const freePro = useFreePro().on;
  const isPro = paid || freePro;
  // The AI coach is a Plus feature (Free has 0 coach messages).
  const locked = !isPro;
  const sendRef = useRef<(t: string) => Promise<void>>(async () => undefined);
  const [listening, setListening] = useState(false);
  const rec = useRef<Recognizer | null>(null);
  const spokeLast = useRef(false);
  const [playing, setPlaying] = useState<number | null>(null);
  const stopVoice = () => { try { rec.current?.abort ? rec.current.abort() : rec.current?.stop(); } catch { /* stopped */ } rec.current = null; setListening(false); try { window.speechSynthesis?.cancel(); } catch { /* none */ } };
  useEffect(() => {
    const hide = () => { if (document.visibilityState === 'hidden') stopVoice(); };
    document.addEventListener('visibilitychange', hide);
    return () => { document.removeEventListener('visibilitychange', hide); stopVoice(); };
  }, []);
  function listen(auto = false) {
    if (!SR) { toast('Voice isn’t available in this browser — try Chrome or Safari.'); return; }
    if (!auto && rec.current) { stopVoice(); return; }
    stopVoice();
    const r = new SR();
    r.lang = navigator.language || 'en-GB';
    r.interimResults = true;
    r.continuous = false;
    let last = '';
    r.onresult = (e) => { last = Array.from(e.results).map((x) => x[0].transcript).join(' ').trim(); setText(last); };
    r.onend = () => { setListening(false); rec.current = null; if (last) { spokeLast.current = true; void sendRef.current(last); } };
    r.onerror = (e) => { setListening(false); if (!auto && e?.error === 'not-allowed') toast('Microphone access is off — allow it in your phone or browser settings.'); };
    rec.current = r;
    setListening(true);
    haptic();
    try { r.start(); } catch { setListening(false); }
  }
  const avoid = useAvoid();
  function sayReply(text: string) {
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      const u = utter(text.replace(/[*_#`>]/g, '').replace(/\s+/g, ' ').slice(0, 1200));
      // A spoken conversation keeps going: listen for the next question once the answer ends.
      u.onend = () => { if (spokeLast.current && document.visibilityState === 'visible') listen(true); };
      window.speechSynthesis.speak(u);
    } catch { /* no voice */ }
  }

  // Only scroll to the newest message once there's a conversation — an empty chat stays at the top.
  useEffect(() => { save(msgs); if (!busy) archiveChat(msgs, chatId); if (msgs.length) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [msgs, busy]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { try { localStorage.setItem(CHAT_ID, chatId); } catch { /* storage blocked */ } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const context = useCoachContext();

  async function send(content: string) {
    const photo = pending;
    const q = content.trim() || (photo ? PHOTO_PROMPT : '');
    if (!q || busy || locked) return;
    haptic();
    // Earlier photos aren't re-sent; the text notes that one was there.
    const history = [...msgs.filter((m) => !m.error).map((m) => (m.thumb ? { ...m, content: `[photo] ${m.content}` } : m)), { role: 'user' as const, content: q }];
    const did = completedActivities(q);
    setMsgs([...msgs, { role: 'user', content: q, thumb: photo?.thumb, ...(did.length ? { activities: did } : {}), ...(!photo && saysCooked(q) ? { cookedText: q } : !photo && (wantsToLog(q) || listsMeal(q)) && !did.length ? { logText: q } : {}) }]);
    setText('');
    setPending(null);
    // Safety first, even offline or without coach access: a fixed reply with real helplines.
    const safe = crisisReply(q);
    if (safe) { setMsgs((m) => [...m, { role: 'assistant', content: safe }]); return; }
    // "How much protein have I got left?": answered from the diary itself, exact, no AI needed.
    const hello = !photo && msgs.length === 0 ? greetingReply(q, useStore.getState().profile?.name) : null;
    if (hello) { setMsgs((m) => [...m, { role: 'assistant', content: hello }]); return; }
    const left = remainingAnswer(q, context);
    if (left) { setMsgs((m) => [...m, { role: 'assistant', content: left }]); return; }
    // "Change my meal plan…": edit the plan in use (or the latest one) in place, with Undo.
    if (!photo && wantsPlanEdit(q)) {
      const st = useStore.getState(), plans = st.savedPlans.filter((p) => !st.settings.coachCreations?.[p.id]?.archived);
      const target = activeOf(plans) ?? [...plans].sort((a, b) => (b.updatedAt ?? b.createdAt) - (a.updatedAt ?? a.createdAt))[0];
      if (!target) { setMsgs((m) => [...m, { role: 'assistant', content: 'You don’t have a saved meal plan yet. Make one in Meal plans first, then tell me what to change.' }]); return; }
      const days = daysOf(target), day = askedDay(q, target, todayKey()), before = days[day];
      setBusy(true);
      try {
        const next = await editPlanAI(context, before, q);
        const changes = planChanges(before, next), what = `“${target.title}”${days.length > 1 ? `, day ${day + 1}` : ''}`;
        useStore.getState().updateSavedPlan(target.id, next, { day, ai: true });
        refreshMeals(target.id);
        setMsgs((m) => [...m, { role: 'assistant', content: changes.length ? `I changed ${what}:\n${changes.map((c) => `• ${c}`).join('\n')}` : `I looked at ${what} but nothing needed changing for that.`, planEdit: { id: target.id, day, before, changes } }]);
      } catch (e) {
        const err = e as Error & { premium?: boolean; signIn?: boolean };
        setMsgs((m) => [...m, { role: 'assistant', content: err.message, error: true, premium: err.premium, signIn: err.signIn && !session }]);
      } finally { setBusy(false); }
      return;
    }
    // "Open my current meal plan", "Bring back the seafood boil I saved": found on the phone, no AI needed.
    const found = photo ? null : savedAsk(q, savedItems(useStore.getState()));
    if (found) {
      const list = found.items.map((i) => ({ title: i.title, sub: KIND_NAME[i.kind][0], to: i.to }));
      setMsgs((m) => [...m, { role: 'assistant', content: list.length === 1 ? 'Here it is.' : list.length ? 'Here’s what you’ve saved.' : `I couldn’t find ${found.what ? `any ${found.what}` : 'that'} in what you’ve saved.`, links: list.length ? list : [{ title: 'My Plans & Saved', sub: 'Look through everything', to: '/my-plans' }] }]);
      return;
    }
    setBusy(true);
    try {
      await aiAllowed();
      const res = await fetch('/api/chat?stream=1', {
        method: 'POST',
        headers: await aiHeaders(),
        body: JSON.stringify({ turns: history.map(({ role, content }) => ({ role, content })), context, ...(photo && { image: { data: photo.data, mediaType: photo.mediaType } }) }),
      });
      const type = res.headers.get('content-type') ?? '';
      if (res.status === 404 || res.status === 501 || (!type.includes('json'))) throw new Error('The coach isn’t switched on yet. It will work once the AI key is added on the server.');
      if (!type.includes('ndjson')) {
        // Errors (and older servers) answer with plain JSON.
        const data = (await res.json()) as CoachReply & { error?: string };
        if (res.status === 401 || res.status === 402) {
          setMsgs((m) => [...m, { role: 'assistant', content: res.status === 401 && session ? 'I couldn’t confirm your sign-in just now. Please send your message again.' : data.error ?? 'More coach messages come with Plus.', error: true, premium: res.status === 402, signIn: res.status === 401 && !session }]);
          return;
        }
        if (!res.ok) throw new Error(data.error || 'Could not reply.');
        setMsgs((m) => [...m, { role: 'assistant', content: data.reply || 'Done.', foods: data.foods, updates: data.profileUpdates, fromPhoto: !!photo }]);
        if (spokeLast.current) sayReply(data.reply || 'Done.');
        return;
      }
      // Live reply: show the words as they're written.
      const reader = res.body!.getReader();
      const dec = new TextDecoder();
      let buf = '', raw = '', started = false;
      let final: CoachReply | null = null;
      const show = (content: string) => setMsgs((m) => {
        const next = [...m];
        if (!started) { started = true; return [...next, { role: 'assistant' as const, content, streaming: true }]; }
        next[next.length - 1] = { ...next[next.length - 1], content };
        return next;
      });
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let nl: number;
        while ((nl = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, nl); buf = buf.slice(nl + 1);
          if (!line.trim()) continue;
          const ev = JSON.parse(line) as { t?: string; done?: CoachReply; error?: string };
          if (ev.error) throw new Error(ev.error);
          if (ev.t) { raw += ev.t; const r = partialReply(raw); if (r) show(r); }
          if (ev.done) final = ev.done;
        }
      }
      if (!final) throw new Error('The reply was cut off. Try again.');
      const done = final;
      const msg: Msg = { role: 'assistant', content: done.reply || (done.foods?.length ? `Suggestions: ${done.foods.map((f) => f.name).join(', ')}` : 'Done.'), foods: done.foods, updates: done.profileUpdates, fromPhoto: !!photo };
      setMsgs((m) => (started ? [...m.slice(0, -1), msg] : [...m, msg]));
      // Someone listening may not see the warning on screen, so it's said first.
      const hits = allergensIn(msg.content, avoid);
      if (spokeLast.current) sayReply(`${hits.length ? `Careful, this mentions ${hits.join(', ').toLowerCase()}, which you avoid. ` : ''}${msg.content}`);
    } catch (e) {
      setMsgs((m) => [...m, { role: 'assistant', content: (e as Error).message, error: true }]);
    } finally {
      setBusy(false);
    }
  }

  sendRef.current = send;
  const nav = useNavigate();
  /** A card or tile was tapped: send it (Plus), or explain the coach is a Plus feature. */
  const ask = (q: string) => { if (locked) { toast('Chatting with Coach comes with Plus'); nav('/premium'); return; } void send(q); };

  return (
    <div className="flex min-h-[calc(100dvh-14rem)] flex-col">
      {header && createPortal(<>
        {msgs.length > 0 && <button onClick={() => { haptic(); setChatId(crypto.randomUUID()); setMsgs([]); }} className="grid h-11 w-11 place-items-center rounded-full bg-surface" aria-label="New chat"><SquarePen size={18} /></button>}
        <button onClick={() => { haptic(); setShowPast(true); }} className="chip !h-11 !bg-surface !px-3.5" data-testid="chat-history" aria-label="Chat history"><History size={16} /> <span className="roomy">Chats</span></button>
      </>, header)}
      <PastChats open={showPast} current={chatId} onClose={() => setShowPast(false)} onPick={(c) => { setShowPast(false); setChatId(c.id); setMsgs(c.msgs); }} />

      <div className={cx('space-y-3 pb-6', !locked && 'flex-1')}>
        {msgs.length === 0 && (
          <div className="space-y-5" data-testid="coach-home">
            <CoachSnapshot />
            <CoachHelp locked={locked} onAsk={ask} onStart={(q) => { if (locked) { ask(q); return; } setText(q); document.querySelector<HTMLTextAreaElement>('[data-testid="coach-input"]')?.focus(); }} onPhoto={() => (locked ? ask('') : fileRef.current?.click())} />
            {locked && <Link to="/premium" className="btn-primary w-full" data-testid="coach-plus">Chat with Coach on Plus</Link>}
            {accountsEnabled && session === null && (
              <div className="card p-4">
                <p className="mb-3 text-[15px] font-semibold">Sign in to keep your diary safe</p>
                <SignInButtons />
              </div>
            )}
          </div>
        )}

        {msgs.map((m, i) => (m.role === 'user' ? (
          <div key={i} className="flex justify-end">
            <div className="flex max-w-[85%] flex-col items-end gap-1.5">
              {m.thumb && <img src={m.thumb} alt="Your photo" className="h-40 w-40 rounded-3xl object-cover" />}
              <p className="whitespace-pre-wrap rounded-3xl rounded-br-md bg-primary px-4 py-2.5 text-[15px] text-on-primary">{m.content}</p>
              {m.activities && <SaveActivities items={m.activities} />}
              {m.logText && <CoachLogCard text={m.logText} />}
              {m.cookedText && <CoachCookedCard text={m.cookedText} />}
              <button onClick={() => setMsgs((all) => all.filter((_, j) => j !== i))} className="flex items-center gap-1 text-[13px] text-dim" aria-label="Delete this message"><Trash2 size={12} /> Delete</button>
            </div>
          </div>
        ) : (
          <div key={i} className="max-w-[92%]">
            <div className={cx('whitespace-pre-wrap rounded-3xl rounded-bl-md px-4 py-3 text-[15px] leading-relaxed', m.error ? 'bg-danger/10 text-ink' : 'bg-surface')} style={m.error ? undefined : { boxShadow: 'var(--shadow)' }}>
              {m.content}
              {m.premium && <Link to="/premium" className="mt-2 block font-semibold text-accent">See plans →</Link>}
              {m.signIn && <div className="mt-3"><SignInButtons /></div>}
              {m.links && <span className="mt-2 block divide-y divide-line">{m.links.map((l) => <Link key={l.to} to={l.to} className="flex min-h-12 items-center gap-3 py-2" data-testid="chat-saved"><span className="min-w-0 flex-1"><span className="block truncate font-semibold">{l.title}</span><span className="block text-[13px] text-silver">{l.sub}</span></span><ChevronRight size={17} className="shrink-0 text-dim" /></Link>)}</span>}
              {m.planEdit && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <Link to={`/coach?view=plan&sub=ai&open=${m.planEdit.id}`} className="chip !h-9 chip-on" data-testid="plan-edit-open">Open meal plan</Link>
                  {m.planEdit.changes.length > 0 && (m.planEdit.undone ? <span className="chip !h-9">Undone ✓</span> : (
                    <button onClick={() => { haptic(); useStore.getState().updateSavedPlan(m.planEdit!.id, m.planEdit!.before, { day: m.planEdit!.day }); refreshMeals(m.planEdit!.id); setMsgs((all) => all.map((x, j) => (j === i ? { ...x, planEdit: { ...x.planEdit!, undone: true } } : x))); toast('Plan restored'); }} className="chip !h-9" data-testid="plan-edit-undo">Undo</button>
                  ))}
                </div>
              )}
            </div>
            {!m.error && <AllergyMention text={m.content} />}
            {!m.error && !m.streaming && i > 0 && msgs[i - 1].role === 'user' && <GuideMention text={msgs[i - 1].content} />}
            <div className="mt-1 flex items-center gap-3 px-1">
              {!m.error && !m.streaming && (
                <button
                  onClick={() => {
                    haptic();
                    if (!('speechSynthesis' in window)) { toast('Your browser can’t read replies aloud.'); return; }
                    window.speechSynthesis.cancel();
                    if (playing === i) { setPlaying(null); return; }
                    const u = utter(m.content.replace(/[*_#`>•]/g, '').replace(/\s+/g, ' ').slice(0, 1500));
                    u.onend = () => setPlaying((p) => (p === i ? null : p));
                    setPlaying(i);
                    window.speechSynthesis.speak(u);
                  }}
                  className={cx('flex items-center gap-1 text-[13px]', playing === i ? 'text-accent' : 'text-dim')}
                  aria-label={playing === i ? 'Stop reading aloud' : 'Read this reply aloud'}
                  data-testid="reply-speak"
                >{playing === i ? <VolumeX size={13} /> : <Volume2 size={13} />} {playing === i ? 'Stop' : 'Listen'}</button>
              )}
              {!m.error && !m.streaming && <button onClick={() => { haptic(); saveRecommendation(m.content, nav); }} className="flex items-center gap-1 text-[13px] text-dim" aria-label="Save this reply" data-testid="reply-save"><Bookmark size={12} /> Save</button>}
              <button onClick={() => setMsgs((all) => all.filter((_, j) => j !== i))} className="flex items-center gap-1 text-[13px] text-dim" aria-label="Delete this reply"><Trash2 size={12} /> Delete</button>
            </div>
            {!!m.foods?.length && <FoodCards foods={m.foods} estimate={m.fromPhoto} onOpen={(food, grams, plan) => setOpen({ food, grams, photo: m.fromPhoto, plan })} />}
            {!!m.updates?.length && (
              <div className="mt-2 rounded-3xl bg-accent/10 p-4">
                <p className="text-sm font-bold text-accent">Update your profile?</p>
                <ul className="mt-1.5 space-y-1 text-sm">{m.updates.map((u) => <li key={u.field + u.value}>• {u.label}</li>)}</ul>
                {m.applied ? (
                  <p className="mt-3 text-sm font-semibold text-accent">Saved to your profile ✓</p>
                ) : (
                  <button onClick={() => { applyUpdates(m.updates!); haptic(); setMsgs((all) => all.map((x, j) => (j === i ? { ...x, applied: true } : x))); }} className="btn-primary mt-3 !h-11 w-full">Save to profile</button>
                )}
              </div>
            )}
          </div>
        )))}

        {busy && !msgs[msgs.length - 1]?.streaming && (
          <div className="inline-flex items-center gap-1.5 rounded-3xl rounded-bl-md bg-surface px-4 py-3.5" style={{ boxShadow: 'var(--shadow)' }} role="status" aria-label="Coach is thinking">
            <span className="mr-1 text-sm font-medium text-silver">Thinking</span>
            {[0, 1, 2].map((d) => <span key={d} className="h-1.5 w-1.5 animate-bounce rounded-full bg-silver" style={{ animationDelay: `${d * 0.15}s` }} />)}
          </div>
        )}
        <div ref={endRef} style={{ scrollMarginBottom: 'calc(env(safe-area-inset-bottom) + 12.5rem)' }} />
      </div>

      {pending && (
        <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+10.75rem)] z-20 mb-2 flex items-center gap-3 self-start rounded-3xl bg-surface p-2 pr-3" style={{ boxShadow: 'var(--shadow)' }}>
          <img src={pending.thumb} alt="Photo to send" className="h-14 w-14 rounded-2xl object-cover" />
          <span className="text-sm font-medium text-silver">Photo ready — add a question or just send</span>
          <button onClick={() => setPending(null)} className="grid h-8 w-8 place-items-center rounded-full bg-raised" aria-label="Remove photo"><X size={15} /></button>
        </div>
      )}
      {locked ? (
        msgs.length > 0 && <Link to="/premium" className="btn-primary w-full" data-testid="coach-plus">Chat with Coach on Plus</Link>
      ) : (
      // The box stays put above the tab bar; messages scroll above it and never sit underneath it.
      <div className="sticky above-bar z-20 pt-4" style={{ background: 'linear-gradient(to top, rgb(var(--bg)) 0%, rgb(var(--bg)) 78%, rgb(var(--bg) / 0) 100%)' }}>
      <p className="mt-1.5 text-center text-[13px] text-dim" data-testid="coach-disclaimer">ⓘ For general wellness only. Not a substitute for professional medical advice.</p>
      <form
        onSubmit={(e) => { e.preventDefault(); spokeLast.current = false; void send(text); }}
        className="flex items-end gap-2"
      >
        <button type="button" onClick={() => fileRef.current?.click()} disabled={busy} className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full bg-surface transition active:scale-95" style={{ boxShadow: 'var(--shadow)' }} aria-label="Add a photo">
          <ImagePlus size={21} />
        </button>
        <input
          ref={fileRef} type="file" accept="image/*" hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try { setPending(await preparePhoto(f)); haptic(); } catch { /* unreadable image */ }
          }}
        />
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); spokeLast.current = false; void send(text); } }}
          rows={1}
          maxLength={2000}
          placeholder={pending ? 'Ask about this photo…' : 'Ask your Coach…'}
          data-testid="coach-input"
          className="field max-h-32 min-h-[52px] flex-1 resize-none !rounded-3xl !bg-surface !py-3.5"
          style={{ boxShadow: 'var(--shadow)' }}
          aria-label="Message"
        />
        {!text.trim() && !pending ? (
          <button type="button" onClick={() => listen()} disabled={busy} className={cx('grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full transition active:scale-95 disabled:opacity-40', listening ? 'animate-pulse bg-primary text-on-primary' : 'bg-primary text-on-primary')} aria-label={listening ? 'Stop listening' : 'Ask by voice'}>
            <Mic size={22} />
          </button>
        ) : (
        <button type="submit" disabled={(!text.trim() && !pending) || busy} className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full bg-primary text-on-primary transition active:scale-95 disabled:opacity-40" aria-label="Send">
          <ArrowUp size={22} strokeWidth={2.5} />
        </button>
        )}
      </form>
      </div>
      )}

      <FoodSheet food={open?.food ?? null} date={todayKey()} preset={open?.photo ? { aiEstimate: open?.grams } : { grams: open?.grams, plan: open?.plan }} onClose={() => setOpen(null)} onSwitchFood={(f) => setOpen((o) => o && { ...o, food: f })} />
    </div>
  );
}

/** Suggested foods, matched to database records so every number is calculated, not generated. */
/** Every earlier conversation with the coach, newest first. */
function PastChats({ open, current, onClose, onPick }: { open: boolean; current: string; onClose: () => void; onPick: (c: PastChat<Msg>) => void }) {
  const [, redraw] = useState(0), [q, setQ] = useState(''), [naming, setNaming] = useState<{ id: string; title: string } | null>(null);
  const all = open ? pastChats<Msg>().filter((c) => c.id !== current) : [], list = findChats(all, q);
  return (
    <Sheet open={open} onClose={() => { setNaming(null); onClose(); }} title={naming ? 'Rename chat' : 'Chat history'}>
      {naming ? <form onSubmit={(e) => { e.preventDefault(); if (!naming.title.trim()) return; renameChat(naming.id, naming.title.trim()); setNaming(null); }}><input autoFocus value={naming.title} maxLength={80} onChange={(e) => setNaming({ ...naming, title: e.target.value })} className="field" aria-label="Chat name" data-testid="chat-name" /><button className="btn-primary mt-3 w-full" disabled={!naming.title.trim()} data-testid="chat-name-save">Save</button></form>
      : all.length === 0 ? <p className="py-6 text-center text-[15px] text-silver">No earlier chats yet.</p> : (
        <div className="pb-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search your chats" className="field" aria-label="Search your chats" data-testid="chat-search" />
          {list.length === 0 && <p className="py-6 text-center text-[15px] text-silver">No chat mentions “{q.trim()}”.</p>}
          <div className="mt-2 divide-y divide-line">{list.map((c) => (
            <div key={c.id} className="flex items-center" data-testid="chat-row">
              <button onClick={() => onPick(c)} className="min-w-0 flex-1 py-3 text-left">
                <p className="truncate text-[15px] font-semibold">{c.title}</p>
                <p className="text-[13px] text-silver">{new Date(c.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} · {c.msgs.length} messages</p>
              </button>
              <button onClick={() => setNaming({ id: c.id, title: c.title })} className="grid h-11 w-9 place-items-center text-silver" aria-label={`Rename chat ${c.title}`} data-testid="chat-rename"><Pencil size={16} /></button>
              <button onClick={() => { if (!window.confirm(`Delete “${c.title}”? Plans and anything you saved from it stay.`)) return; removeChat(c.id); redraw((x) => x + 1); }} className="grid h-11 w-9 place-items-center text-silver" aria-label={`Delete chat ${c.title}`} data-testid="chat-delete"><Trash2 size={16} /></button>
            </div>
          ))}</div>
        </div>
      )}
    </Sheet>
  );
}

function FoodCards({ foods, onOpen, estimate }: { foods: CoachFood[]; onOpen: (f: Food, grams?: number, plan?: boolean) => void; estimate?: boolean }) {
  const [toGrocery, grocerySheet] = useAddToGrocery();
  const { db } = useFoodDb();
  const custom = useStore((s) => s.customFoods);
  const avoid = useAvoid();
  const rows = useMemo(
    // Suggestions never include something they avoid (a photo of their own meal still shows what's in it).
    // Only records with real numbers: a match without calories and protein is treated as not found.
    () => (db ? foods.map((f) => { const m = confidentMatch([...f.searchQueries, f.localName, f.name].filter(Boolean), { custom }); return { f, match: m && m.per100.kcal != null && m.per100.kcal > 0 && m.per100.protein != null ? m : undefined }; }).filter(({ f, match }) => !isAlcoholic(f.name) && (estimate || !(foodAllergens({ name: f.name }, avoid).length || (match && foodAllergens(match, avoid).length)))) : []),
    [db, foods, custom, avoid, estimate],
  );
  if (!rows.length) return null;
  return (
    <div className="card mt-2 p-2">
      {rows.map(({ f, match }, i) => {
        const g = f.portionGrams || 100;
        const n = match ? nutrientsFor(match.per100, g) : null;
        const title = f.localName && f.localName !== f.name ? f.localName : f.name;
        return match ? (
          <div key={i} className="rounded-2xl px-3 py-2.5" data-testid="coach-food">
          <button onClick={() => { haptic(); onOpen(match, f.portionGrams || undefined); }} className="flex w-full items-center gap-3 text-left">
            <FoodVisual name={match.name} category={match.category} size={48} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold">{title}{title !== f.name && <span className="font-normal text-silver"> · {f.name}</span>}</p>
              <p className="num text-xs text-silver">
                {estimate && f.portionGrams ? `~${g} g (AI estimate)` : `${g} g${f.portionGrams ? ' portion' : ''}`} · {n?.kcal != null ? `${energy(n.kcal)} · ` : ''}<span className="text-accent">{fmt(n!.protein, 1)} g protein</span>
              </p>
              <p className="truncate text-[13px] text-dim">Matched: {splitName(match.name).title}</p>
            </div>
            <ChevronRight size={16} className="shrink-0 text-dim" />
          </button>
          <div className="mt-2 flex gap-2 pl-[60px]">
            <button onClick={() => { haptic(); onOpen(match, f.portionGrams || undefined); }} className="chip chip-on !h-8 !px-3 text-[13px]">{estimate ? 'Check & log' : 'Log it'}</button>
            {!estimate && <button onClick={() => { haptic(); onOpen(match, f.portionGrams || undefined, true); }} className="chip !h-8 !px-3 text-[13px]">Plan it</button>}
            <button onClick={() => { haptic(); toGrocery([makeItem(splitName(match.name).title, g, 'g', { manual: true })], title); }} className="chip !h-8 !px-3 text-[13px]" data-testid="coach-food-grocery">+ Grocery</button>
            {grocerySheet}
          </div>
          </div>
        ) : (
          <Link key={i} to={`/add?q=${encodeURIComponent(f.searchQueries[0] ?? f.name)}`} className="flex items-center gap-3 rounded-2xl p-2">
            <FoodVisual name={f.name} size={48} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[15px] font-semibold">{title}</p>
              <p className="text-xs text-dim">Not in our database yet — tap to search</p>
            </div>
            <ChevronRight size={16} className="shrink-0 text-dim" />
          </Link>
        );
      })}
    </div>
  );
}

/** "You walked 40 min — save it?" under a chat message that says an activity was done. No duplicates. */
function SaveActivities({ items }: { items: SaidExercise[] }) {
  const add = useStore((s) => s.addExercise);
  const exercises = useStore((s) => s.exercises);
  const kg = useStore((s) => (s.weights.length ? s.weights[s.weights.length - 1].kg : s.profile?.bodyWeightKg ?? 70));
  const today = todayKey();
  const saved = (x: SaidExercise) => exercises.some((e) => e.date === today && e.type === x.type && e.minutes === x.minutes);
  const left = items.filter((x) => !saved(x));
  if (!left.length) return <p className="text-[13px] text-silver">Saved to today’s activity ✓</p>;
  return (
    <div className="w-full rounded-2xl bg-surface p-3 text-left" style={{ boxShadow: 'var(--shadow)' }}>
      <p className="text-[13px] font-semibold">Save to today’s activity?</p>
      <p className="text-[13px] text-silver">{left.map((x) => `${EXERCISES[x.type!].label}, ${x.minutes} min${x.km ? `, ${x.km} km` : ''}`).join(' · ')}</p>
      <button onClick={() => { for (const x of left) add({ date: today, type: x.type!, intensity: x.intensity, minutes: x.minutes!, kcal: burnedKcal(x.type!, x.intensity, x.minutes!, kg), ...(x.km ? { km: x.km } : {}), source: 'coach' }); haptic(15); toast('Activity saved (calories are an estimate)'); }} className="chip chip-on mt-2 !h-8 !px-3 text-[13px]">Save</button>
    </div>
  );
}

/** Meal plans, in one place: this week's planned meals (calendar, grocery list) and AI day/week plans. */
function MealPlans() {
  // Week Plan first (planned meals + grocery list); "Make a plan" for AI plans. ?sub=ai, ?open= or ?ask= open the AI side.
  const [sub, setSub] = useState<'week' | 'ai'>(() => { const p = new URLSearchParams(location.search); return p.get('sub') === 'ai' || p.get('open') || p.get('ask') ? 'ai' : 'week'; });
  return (
    <div>
      <div className="mb-4"><Segmented full value={sub} onChange={(v) => { haptic(); setSub(v); }} options={[{ value: 'week', label: 'Week Plan' }, { value: 'ai', label: 'Make a plan' }]} /></div>
      {sub === 'week' ? <Suspense fallback={null}><PlannerEmbedded embedded /></Suspense> : <PlanView />}
    </div>
  );
}
const PlannerEmbedded = lazy(() => import('./Planner'));
