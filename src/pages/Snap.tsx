import { AiOffError } from '@/lib/aiOk';
import { AddExtras } from '@/components/AddExtras';
import { asExtra, extraAmount, extraGrams, type Extra } from '@/lib/extras';
import { MacroSplit, mainFor, part } from '@/components/MacroSplit';
import { energy, energyNum, energyUnit } from '@/lib/show';
import { NumField } from '@/components/NumField';
import { typed } from '@/lib/typed';
import { NATIVE } from '@/lib/web';
import type { RecognitionResult } from '@/lib/recognition';
import { plainError } from '@/lib/plainError';
import { asRecognition, gramsFor, lastAmount, parseSaid } from '@/lib/describe';
import { photoFingerprint, recall, remember } from '@/lib/scanMemory';
import { MenuFits } from '@/components/MenuFits';
import { PHOTO_ONLY } from '@/lib/photoDiary';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { BackButton } from '@/components/BackHeader';
import { BookOpen, Check, ChevronRight, CircleCheck, Crown, Droplet, Drumstick, Flame, Minus, Pencil, Plus, Wheat, Focus, ImagePlus, Loader2, Mic, RotateCcw, ScanBarcode, ScanLine, ScanSearch, ScanText, Search, X, Zap } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useFoodDb, usePhotoUrl } from '@/lib/hooks';
import { deletePhoto, getPhoto, resizeImage, savePhoto } from '@/lib/photos';
import { ConnectionLostError, recognizeFollowUp, recognizeLeftovers, recognizeMenuUrl, matchItem, matchItems, pickKey, portionConfidence, recognizeMenu, sendFeedback, PremiumRequiredError, SignInRequiredError, readLabelPhoto, recognizePhoto, recognizeText, RecognitionUnavailableError, ScanLimitError, type MatchedItem } from '@/lib/recognize-client';
import { refreshPremium } from '@/lib/premium';
import { searchFoods, splitName, loadAllFoods } from '@/lib/foods';
import { todayKey } from '@/lib/dates';
import type { Food, Per100 } from '@/lib/types';
import { FoodSheet } from '@/components/FoodSheet';
import { SignInButtons } from '@/components/SignIn';
import { accountsEnabled, useSession } from '@/lib/account';
import { FoodVisual } from '@/components/FoodIcon';
import { Segmented, StateBadge, cx, fmt } from '@/components/ui';
import { haptic, tappedTwice, toast } from '@/components/fx';
import { labelHighlights, labelPer100 } from '@/lib/label';
import { COOKING_METHODS, type CookingMethod } from '@/lib/recognition';
import { suggestPortions, type PortionRow } from '@/lib/portion';
import { useDay, useDayTargets } from '@/lib/hooks';
import { PortionCoach } from '@/components/PortionCoach';
import { PriorityGlance, usePriorityNutrients } from '@/components/Nutrients';
import { ALL_KEYS, isDetail } from '@/lib/nutrients';
import { useDetails, valueOf } from '@/lib/nutrientDetails';
import { AllergyTag } from '@/components/Allergy';
import { MealDateSheet, MEAL_PARAM } from '@/components/MealDateSheet';
import { MEAL_LABELS } from '@/lib/meals';
import { handOver } from '@/lib/plateDraft';
import { dishForWithout } from '@/lib/without';
import { withoutParts } from '@/lib/plates';
import { servingOf } from '@/lib/plantProtein';
import { History as HistoryIcon, Bookmark, Layers, CalendarPlus, Trash2 } from 'lucide-react';
import { Sheet } from '@/components/ui';

const MEAL_LABEL = (m: Meal) => MEAL_LABELS[m];
import { recordScan, removeScan, scanHistory, scanStatusLabel, setScanStatus, type ScanRecord, type ScanStatus } from '@/lib/scanHistory';
import { relativeDay } from '@/lib/dates';
import type { Meal } from '@/lib/types';

type Phase = 'diary' | 'camera' | 'describe' | 'signin' | 'analyzing' | 'results' | 'label' | 'unavailable' | 'premium' | 'limit' | 'error';

export default function Snap() {
  const session = useSession();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const date = params.get('date') ?? todayKey();
  const back = () => nav(date === todayKey() ? '/' : `/?date=${date}`);
  const premiumToken = useStore((s) => s.premium?.token);
  const addEntry = useStore((s) => s.addEntry);
  const custom = useStore((s) => s.customFoods);
  const entries = useStore((s) => s.entries);
  const { db } = useFoodDb();
  // The meal is the person's choice: from the page they came from (?meal=) or asked once, never guessed from the clock.
  const [meal, setMeal] = useState<Meal | undefined>(MEAL_PARAM(params.get('meal')));
  const [ask, setAsk] = useState<null | { title: string; cta: string; future?: boolean; run: (m: Meal, d: string) => void }>(null);
  /** Run a logging step with the chosen meal and day, asking first if no meal has been chosen yet. */
  const withMeal = (run: (m: Meal, d: string) => void, key = 'all') => {
    if (meal) return tappedTwice(`scan:${key}`) ? undefined : run(meal, date);
    setAsk({ title: 'Add to diary', cta: 'Add to diary', run: (m, d) => { setMeal(m); run(m, d); } });
  };
  const [historyOpen, setHistoryOpen] = useState(false);
  const scanId = useRef(`s${Date.now()}`);
  // What happened to this scan (Added to Diary / Saved for later / Planned for …), kept in Scan history.
  const [scanStatus, setScanStatusState] = useState<ScanStatus | undefined>();
  /** Read on the phone from the person's own words: their amounts, not an AI estimate. */
  const [onPhone, setOnPhone] = useState(false);
  const mark = (st: ScanStatus, id = scanId.current) => { if (id === scanId.current) setScanStatusState(st); setScanStatus(id, st); };

  const [phase, setPhase] = useState<Phase>(params.get('mode') === 'describe' ? 'describe' : 'camera');
  const [described, setDescribed] = useState(params.get('q') ?? '');
  const [photoId, setPhotoId] = useState<string>();
  const [error, setError] = useState('');
  const [, setLeft] = useState<{ left: number; limit: number } | null>(null);
  const [note, setNote] = useState('');
  const [quality, setQuality] = useState<'good' | 'fair' | 'poor'>('good');
  const [matches, setMatches] = useState<MatchedItem[]>([]);
  const [pick, setPick] = useState<{ food: Food; grams?: number; label: string; index: number } | null>(null);
  const [logged, setLogged] = useState<Set<number>>(new Set());
  // Results open as a simple summary; "Fix results" shows every food, weight and extra.
  const [fixing, setFixing] = useState(false);
  const [labelMode, setLabelMode] = useState(params.get('mode') === 'label');
  const [menuMode, setMenuMode] = useState(params.get('mode') === 'menu');
  // The results came from a restaurant menu, not a plate.
  const [isMenu, setIsMenu] = useState(false);
  const [label, setLabel] = useState<{ name: string; per100: Per100; servingGrams: number; unit: 'g' | 'ml'; note: string } | null>(null);
  const upsertCustomFood = useStore((s) => s.upsertCustomFood);
  const photoUrl = usePhotoUrl(photoId);

  // Remove the photo on exit if nothing was logged with it.
  const photoRef = useRef<string>();
  photoRef.current = photoId;
  useEffect(() => () => {
    const id = photoRef.current;
    // Handing the photo to manual search (/add?photo=…) keeps it; that page cleans up instead.
    if (window.location.pathname.startsWith(`${import.meta.env.BASE_URL}add`) || window.location.pathname.startsWith(`${import.meta.env.BASE_URL}meal`)) return;
    if (id && !useStore.getState().entries.some((e) => e.photoId === id)) void deletePhoto(id);
  }, []);

  // Photo-diary mode: keep the photo without numbers; it can still be analysed afterwards.
  const photoDiary = useStore((s) => s.settings.tracking === 'photo');
  async function saveToDiary(file: Blob) {
    let id: string;
    try { id = await savePhoto(file); } catch { toast('Couldn’t save the photo on this phone, so scanning it instead.'); return analyse(file); }
    setPhotoId(id);
    lastTry.current = { photoId: id };
    setPhase('diary');
    withMeal((m, d) => addEntry({ date: d, meal: m, food: PHOTO_ONLY, grams: 1, photoId: id, note: 'Photo diary' }));
  }
  /** Once a diary photo is logged with real foods, its numberless placeholder goes away. */
  const dropDiaryEntry = () => {
    const st = useStore.getState();
    for (const e of st.entries) if (e.foodId === PHOTO_ONLY.id && e.photoId && e.photoId === photoId) st.removeEntry(e.id);
  };

  // What was last sent, so a failed scan can be retried without taking the photo again.
  const lastTry = useRef<{ photoId?: string; text?: string } | null>(null);
  const [retryable, setRetryable] = useState(false);

  /** A menu behind a QR code or link: the server opens it and lists the dishes. */
  /** Free, on-phone reading of a description: each food matched in the database, amounts from its servings. */
  async function describeLocally(text: string) {
    setPhase('analyzing');
    setOnPhone(true);
    await waitForDb();
    const said = parseSaid(text);
    if (!said.length) { setError('Say or type the foods, e.g. “2 eggs and a cup of rice”.'); setPhase('error'); return; }
    const ms = matchItems(asRecognition(said), custom, useStore.getState().picks).flatMap((m, i) => {
      const f = dishForWithout(said[i].text, m.candidates[0], said[i].without);
      const stated = f && (said[i].qty != null || said[i].unit) ? gramsFor(f, said[i].qty, said[i].unit, said[i].size) : null;
      // Nothing said about the amount: their own last amount of this food, if they've logged it before.
      const usual = f && !stated && said[i].qty == null && !said[i].unit ? lastAmount(useStore.getState().entries, f) : null;
      const g = stated ?? (usual ? { grams: usual } : f ? gramsFor(f, null, null) : null);
      const sized = (x: typeof m, grams: number) => ({ ...x, item: { ...x.item, estimatedGrams: grams, gramsLow: grams, gramsHigh: grams, confidence: 'high' as const } });
      // "Lasagne without cheese": the ingredients that are left, each with its own amount.
      const left = f && said[i].without ? withoutParts(f, g?.grams ?? servingOf(f).grams, said[i].without!) : null;
      if (left) return left.map((x) => sized({ ...m, item: { ...m.item, name: x.name }, candidates: [x.food] }, x.grams));
      return [g ? sized(m, g.grams) : m];
    });
    setIsMenu(false);
    setNote('Found on your phone from what you described. Check each food and amount — anything without an amount needs one.');
    setQuality('fair');
    setLeft(null);
    setMatches(ms);
    setPhase('results');
  }

  /** Several photos at once (e.g. starter, main and drink): each is scanned, then all the foods are listed together. */
  async function analyseMany(files: Blob[]) {
    setRetryable(false);
    setIsMenu(false);
    setPhase('analyzing');
    setOnPhone(false);
    try {
      await refreshPremium();
      const token = useStore.getState().premium?.token ?? premiumToken;
      const items: RecognitionResult['items'] = [];
      const notes: string[] = [];
      let quality: 'good' | 'fair' | 'poor' = 'good';
      for (const f of files) {
        const small = await resizeImage(f).catch(() => f);
        const hash = await photoFingerprint(small);
        const r = recall(hash, 'food') ?? await recognizePhoto(small, token);
        remember(hash, 'food', r);
        if (r.isFood) items.push(...r.items);
        if (r.note) notes.push(r.note);
        if (r.photoQuality === 'poor' || (r.photoQuality === 'fair' && quality === 'good')) quality = r.photoQuality;
      }
      await waitForDb();
      if (!items.length) { setError('No food found in those photos.'); setPhase('error'); return; }
      setNote(`${files.length} photos scanned together.${notes.length ? ` ${notes.join(' ')}` : ''}`);
      setQuality(quality);
      setLeft(null);
      setMatches(matchItems({ isFood: true, photoQuality: quality, items, note: '' }, custom, useStore.getState().picks));
      setPhase('results');
    } catch (e) {
      if (e instanceof SignInRequiredError) setPhase('signin');
      else if (e instanceof PremiumRequiredError) { setError(e.message); setPhase('premium'); }
      else if (e instanceof ScanLimitError) { setError(e.message || 'AI scans used up.'); setPhase('limit'); }
      else if (e instanceof RecognitionUnavailableError) setPhase('unavailable');
      else { setError(plainError(e, 'Something went wrong.')); setPhase('error'); }
    }
  }

  async function analyseMenuUrl(url: string) {
    setRetryable(false);
    setPhase('analyzing');
    setOnPhone(false);
    try {
      const result = await recognizeMenuUrl(url);
      setIsMenu(true);
      await waitForDb();
      if (!result.isFood || !result.items.length) { setError(result.note || 'No dishes found on that menu. Take a photo of it instead.'); setPhase('error'); return; }
      setNote(result.note);
      setQuality(result.photoQuality ?? 'good');
      setMatches(matchItems(result, custom, useStore.getState().picks));
      setFixing(false);
      setPhase('results');
    } catch (e) {
      if (e instanceof SignInRequiredError) setPhase('signin');
      else if (e instanceof PremiumRequiredError) { setError(e.message); setPhase('premium'); }
      else { setError(plainError(e, 'Couldn’t read that menu.')); setPhase('error'); }
    }
  }

  async function analyse(file: Blob | null, text?: string, savedId?: string) {
    // Show progress straight away, before any saving or resizing.
    setRetryable(false);
    setPhase('analyzing');
    setOnPhone(false);
    let small: Blob | undefined;
    let id = savedId;
    // Saving the photo on the phone is a nice-to-have (retry, diary thumbnails). If storage is
    // blocked or full (e.g. private browsing), scan the photo anyway instead of silently stopping.
    try {
      if (savedId) {
        small = (await getPhoto(savedId)) ?? undefined;
      } else if (file) {
        id = await savePhoto(file);
        setPhotoId(id);
        small = (await getPhoto(id)) ?? file;
      }
    } catch {
      id = undefined;
      small = file ? await resizeImage(file).catch(() => file) : undefined;
    }
    lastTry.current = { photoId: id, text };
    try {
      await refreshPremium();
      const token = useStore.getState().premium?.token ?? premiumToken;
      if (labelMode && small) {
        const read = await readLabelPhoto(small);
        const per100 = labelPer100(read);
        if (!per100) {
          setError(!read.isLabel ? read.note || 'That doesn’t look like a nutrition label. Photograph the nutrition table on the pack.' : read.basis === 'perServing' && !read.servingGrams ? 'This label only gives values per serving and the serving size isn’t readable. Try including the serving size in the photo.' : 'Couldn’t read the numbers clearly. Try again with the label flat and well lit.');
          setPhase('error');
          return;
        }
        setLabel({ name: read.name, per100, servingGrams: read.servingGrams, unit: read.basis === 'per100ml' ? 'ml' : 'g', note: read.note });
        setPhase('label');
        return;
      }
      // Same photo, same answer (and no extra AI scan): reuse the earlier result for an identical photo.
      const memMode = menuMode ? 'menu' : 'food';
      const hash = small ? await photoFingerprint(small) : null;
      const remembered = recall(hash, memMode);
      const result = remembered ?? (small ? (menuMode ? await recognizeMenu(small, token) : await recognizePhoto(small, token)) : await recognizeText(text ?? '', token));
      if (!remembered && small) remember(hash, memMode, result);
      setIsMenu(menuMode && !!small);
      await waitForDb();
      if (!result.isFood || !result.items.length) {
        setError(result.note || (file ? 'No food found in this photo.' : 'No food found in that description.'));
        setPhase('error');
        return;
      }
      setNote(remembered ? `You scanned this exact photo before, so this is the same result as last time (no extra scan used).${result.note ? ` ${result.note}` : ''}` : result.note);
      setQuality(result.photoQuality ?? 'fair');
      const r = result as typeof result & { scansLeft?: number; scanLimit?: number };
      setLeft(r.scanLimit != null && r.scanLimit < 900 && r.scansLeft != null ? { left: r.scansLeft, limit: r.scanLimit } : null);
      setMatches(matchItems(result, custom, useStore.getState().picks));
      setPhase('results');
    } catch (e) {
      // Typed or spoken food never dead-ends: without AI (signed out, limit reached, AI off),
      // the phone reads the description itself and finds each food in the database.
      if (!file && text?.trim() && (e instanceof AiOffError || e instanceof SignInRequiredError || e instanceof ScanLimitError || e instanceof RecognitionUnavailableError || e instanceof ConnectionLostError || e instanceof PremiumRequiredError)) { await describeLocally(text); return; }
      if (e instanceof SignInRequiredError) setPhase('signin');
      else if (e instanceof PremiumRequiredError) { setError(e.message); setPhase('premium'); }
      else if (e instanceof ScanLimitError) { setError(e.message || 'Monthly photo scans used up.'); setPhase('limit'); }
      else if (e instanceof RecognitionUnavailableError) setPhase('unavailable');
      else {
        // Network or server trouble: the photo is kept on the phone, so it can be tried again.
        const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
        setError(offline ? 'You’re offline. Your photo is saved — try again when you’re connected.' : plainError(e, 'Something went wrong.'));
        setRetryable(true);
        setPhase('error');
      }
    }
  }

  // Matching needs the food database loaded.
  const dbRef = useRef(db);
  dbRef.current = db;
  const waitForDb = () =>
    new Promise<void>((resolve) => {
      const tick = () => (dbRef.current ? resolve() : setTimeout(tick, 100));
      tick();
    // The world's other dishes load just after the main list: give them a few seconds, but never hold a result back for long.
    }).then(() => Promise.race([loadAllFoods().catch(() => {}), new Promise((r) => setTimeout(r, 6000))]));

  function retake() {
    if (photoId && !entries.some((e) => e.photoId === photoId)) void deletePhoto(photoId);
    setPhotoId(undefined);
    setMatches([]);
    setLogged(new Set());
    setPhase('camera');
  }

  // Voice: the phone's own speech-to-text fills the description box (nothing is recorded or stored).
  type Recognizer = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null; onend: (() => void) | null; onerror: (() => void) | null };
  const SR = typeof window !== 'undefined' ? ((window as unknown as Record<string, unknown>).SpeechRecognition ?? (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as (new () => Recognizer) | undefined : undefined;
  const canListen = !!SR;
  const [listening, setListening] = useState(false);
  const recRef = useRef<Recognizer | null>(null);
  function listen() {
    haptic();
    if (listening) { recRef.current?.stop(); return; }
    if (!SR) return;
    const rec = new SR();
    rec.lang = navigator.language || 'en-GB';
    rec.interimResults = false;
    rec.continuous = false;
    const before = described.trim();
    rec.onresult = (e) => { const said = Array.from(e.results).map((r) => r[0].transcript).join(' ').trim(); if (said) setDescribed((before ? `${before}, ` : '') + said); };
    rec.onend = () => setListening(false);
    rec.onerror = () => { setListening(false); toast('Couldn’t hear that — check microphone permission, or type it.'); };
    recRef.current = rec;
    setListening(true);
    try { rec.start(); } catch { setListening(false); }
  }

  const manualUrl = (q = '') => `/add?${new URLSearchParams({ ...(q && { q }), ...(photoId && { photo: photoId }), ...(date !== todayKey() && { date }) })}`;

  // Signed out: say so before they take a photo, not after.
  // Each scan is kept in Scan history (this phone only) so it can be reused later.
  useEffect(() => {
    if (phase !== 'results' || isMenu || !matches.length) return;
    const items = matches.flatMap((m) => (m.candidates[0] && m.item.estimatedGrams > 0 ? [{ food: m.candidates[0], grams: Math.round(m.item.estimatedGrams) }] : []));
    recordScan({ id: scanId.current, at: Date.now(), dish: dishName(matches.map((m) => m.item.name)), photoId, items });
  }, [phase, isMenu, matches, photoId]);

  const sheets = (
    <>
      <MealDateSheet open={!!ask} onClose={() => setAsk(null)} title={ask?.title ?? ''} cta={ask?.cta ?? ''} meal={meal} date={ask?.future ? undefined : date} future={ask?.future} onConfirm={(m, d) => { const a = ask; if (tappedTwice('scan-ask')) return; setAsk(null); a?.run(m, d); }}>{ask?.future && <p className="mb-3 text-[14px] text-silver">Choose when you intend to eat it. It shows in the Diary under Planned and isn’t counted until you eat it.</p>}</MealDateSheet>
      <ScanHistorySheet open={historyOpen} onClose={() => setHistoryOpen(false)}
        onAdd={(r) => { setHistoryOpen(false); setAsk({ title: `Add ${r.dish}`, cta: 'Add to diary', run: (m, d) => { r.items.forEach((x) => addEntry({ date: d, meal: m, food: x.food, grams: x.grams, note: 'From a previous scan — portion estimated' })); mark({ kind: 'logged', date: d, at: Date.now() }, r.id); toast(`Added to ${MEAL_LABEL(m)} · ${relativeDay(d)}`); setAsk(null); } }); }}
        onPlan={(r) => { setHistoryOpen(false); setAsk({ title: `Plan ${r.dish}`, cta: 'Add to Meal Plan', future: true, run: (m, d) => { r.items.forEach((x) => addEntry({ date: d, meal: m, food: x.food, grams: x.grams, planned: true, note: 'Planned from a previous scan' })); mark({ kind: 'planned', date: d, at: Date.now() }, r.id); toast(`Planned for ${MEAL_LABEL(m)} · ${relativeDay(d)} — shows in the Diary under Planned`); setAsk(null); } }); }}
        onSave={(r) => { useStore.getState().saveMeal(r.dish, r.items.map((x) => ({ id: '', date, meal: 'snack', foodId: x.food.id, food: x.food, grams: x.grams, createdAt: Date.now() })) as never); mark({ kind: 'saved', at: Date.now() }, r.id); toast(`Saved “${r.dish}” to Saved meals`); }}
      />
    </>
  );

  if (accountsEnabled && session === null && phase === 'camera') {
    return (
      <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-12">
        <header className="pt-safe flex items-center pb-4">
          <BackButton onClick={back} />
        </header>
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">Sign in to use AI</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-silver">A free account gets 3 AI scans a day, and keeps your log safe on any phone.</p>
        <div className="card mt-6 p-5"><SignInButtons /></div>
        <Link to={manualUrl()} className="btn-ghost mt-3 w-full">Search foods instead — always free</Link>
      </div>
    );
  }
  if (phase === 'camera') return <>{sheets}<Camera onHistory={() => setHistoryOpen(true)} onClose={back} onCaptureMany={(fs) => void analyseMany(fs)} onCapture={(b) => (photoDiary && !labelMode && !menuMode ? saveToDiary(b) : analyse(b)).catch((e: Error) => { setError(e.message || 'Something went wrong. Try again.'); setRetryable(true); setPhase('error'); })} mode={labelMode ? 'label' : menuMode ? 'menu' : 'food'} onMode={(m) => { haptic(); setLabelMode(m === 'label'); setMenuMode(m === 'menu'); }} onBarcode={() => nav(`/barcode${date !== todayKey() ? `?date=${date}` : ''}`)} onMenuUrl={(u) => void analyseMenuUrl(u)} /></>;
  if (phase === 'describe') {
    return (
      <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-12">
        <header className="pt-safe flex items-center pb-4">
          <BackButton onClick={back} />
        </header>
        <h1 className="text-[28px] font-extrabold leading-tight tracking-tight">Describe your meal</h1>
        <p className="mt-1 text-[15px] text-silver">Type or say what you ate — at home or eating out. We’ll find each food; you check the amounts.</p>
        <textarea autoFocus value={described} onChange={(e) => setDescribed(e.target.value)} maxLength={500} rows={4} placeholder="e.g. 2 scrambled eggs, a slice of wholemeal toast and a latte" className="field mt-5 !h-auto resize-none py-4 text-[17px]" />
        <div className="mt-3 flex flex-wrap gap-2">
          {['Chicken Caesar salad', 'Bowl of porridge with banana', 'Cheeseburger and fries', 'Chicken tikka masala with rice'].map((x) => (
            <button key={x} onClick={() => setDescribed(x)} className="chip !h-9">{x}</button>
          ))}
        </div>
        <div className="mt-6 flex gap-2">
          {canListen && (
            <button onClick={listen} className={cx('btn !h-14 !w-14 shrink-0 !px-0', listening ? 'bg-danger text-white' : 'bg-surface text-ink')} style={{ boxShadow: 'var(--shadow)' }} aria-label={listening ? 'Stop listening' : 'Say what you ate'}>
              <Mic size={22} />
            </button>
          )}
          <button onClick={() => void analyse(null, described)} disabled={described.trim().length < 3} className="btn-primary flex-1">Find foods</button>
        </div>
        {canListen && <p className="mt-2 text-xs text-dim">{listening ? 'Listening… say what you ate, then tap the mic again.' : 'Tap the mic to say it instead of typing.'}</p>}
      </div>
    );
  }

  if (phase === 'results' && !isMenu && !fixing && matches.length > 0 && logged.size === 0) {
    return (
      <>{sheets}<QuickResult
        matches={matches}
        photoUrl={photoUrl}
        quality={quality}
        note={note}
        onClose={back}
        onRetake={retake}
        onFollowUp={async (said) => {
          try {
            const r = await recognizeFollowUp(matches.map((m) => ({ name: m.item.name, grams: m.item.estimatedGrams })), said);
            if (!r.isFood || !r.items.length) { toast(r.note || 'Couldn’t apply that. Try saying it another way.'); return false; }
            setMatches(matchItems(r, custom, useStore.getState().picks));
            if (r.note) setNote(r.note);
            toast('Updated');
            return true;
          } catch (e) {
            toast(e instanceof SignInRequiredError ? 'Sign in to ask about your meal.' : e instanceof RecognitionUnavailableError ? 'Follow-ups need a connection to the server.' : plainError(e, 'Couldn’t update. Try again.'));
            return false;
          }
        }}
        onFix={(servings, extras) => {
          haptic();
          if (servings !== 1) setMatches((ms) => ms.map((m) => ({ ...m, item: { ...m.item, estimatedGrams: Math.round(m.item.estimatedGrams * servings), gramsLow: Math.round(m.item.gramsLow * servings), gramsHigh: Math.round(m.item.gramsHigh * servings) } })));
          // What they added comes along, with the amount they gave.
          if (extras.length) setMatches((ms) => [...ms, ...extras.map((x): MatchedItem => ({ item: { ...ms[0].item, name: x.name, localName: '', cuisine: '', method: 'none', size: 'medium', hidden: [], ingredients: [], searchQueries: [x.name], confidence: 'high', kcalCheck: undefined, estimatedGrams: extraGrams(x), gramsLow: extraGrams(x), gramsHigh: extraGrams(x) }, candidates: [x.food], ingredients: [], hidden: [] }))]);
          setFixing(true);
        }}
        onPlate={(rows, extras, name) => {
          haptic();
          nav(handOver([...rows, ...extras].map((r) => ({ ...r, ai: !onPhone })), { name, date, photoId }));
        }}
        onDone={(rows, extras) => setAsk({ title: 'Add to diary', cta: `Add ${rows.length + extras.length} food${rows.length + extras.length > 1 ? 's' : ''} to diary`, run: (m, d) => {
          dropDiaryEntry();
          rows.forEach((r, k) => addEntry({ date: d, meal: m, food: r.food, grams: r.grams, photoId: k === 0 ? photoId : undefined, note: 'Portion estimated by AI — edit to your real weight' }));
          extras.forEach((x) => addEntry({ date: d, meal: m, food: x.food, grams: x.grams, note: `Added by you to ${x.dish}` }));
          mark({ kind: 'logged', date: d, at: Date.now() });
          toast(`Added to ${MEAL_LABEL(m)} · ${relativeDay(d)} — tap any food to set the real weight`);
          setAsk(null); nav(d === todayKey() ? '/' : `/?date=${d}`);
        } })}
        onPlan={(rows, extras) => setAsk({ title: 'Plan this meal', cta: 'Add to Meal Plan', future: true, run: (m, d) => {
          [...rows, ...extras].forEach((r) => addEntry({ date: d, meal: m, food: r.food, grams: r.grams, planned: true, note: 'Planned from a scan' }));
          mark({ kind: 'planned', date: d, at: Date.now() });
          toast(`Planned for ${MEAL_LABEL(m)} · ${relativeDay(d)} — in the Diary under Planned, not counted until you eat it`);
          setAsk(null);
        } })}
        onSaveLater={(rows, extras, name) => {
          haptic();
          const st = useStore.getState();
          const list = [...rows, ...extras].map((r) => ({ id: '', date, meal: 'snack' as Meal, foodId: r.food.id, food: r.food, grams: r.grams, createdAt: Date.now() }));
          st.saveMeal(name, list as never);
          mark({ kind: 'saved', at: Date.now() });
          toast(`Saved “${name}” to Saved meals — not counted as eaten`);
        }}
        onHistory={() => setHistoryOpen(true)}
        status={scanStatus}
        onRecipe={() => nav(`/recipe?scan=${scanId.current}`)}
        onAsk={(q) => nav(`/coach?ask=${encodeURIComponent(q)}`)}
      /></>
    );
  }

  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-12">
      {sheets}
      <h1 className="sr-only">Scan food</h1>
      <header className="pt-safe flex items-center justify-between pb-4">
        <button onClick={back} className="grid h-11 w-11 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }} aria-label="Close">
          <X size={20} strokeWidth={2.4} />
        </button>
        <button onClick={retake} className="flex h-11 items-center gap-2 rounded-full bg-surface px-4 text-sm font-semibold" style={{ boxShadow: 'var(--shadow)' }}>
          <RotateCcw size={16} /> Retake
        </button>
      </header>

      <div className={cx('relative overflow-hidden rounded-3xl bg-raised', !photoUrl && 'h-16')} style={photoUrl ? { aspectRatio: '4 / 3' } : undefined}>
        {photoUrl && <img src={photoUrl} alt="Your meal" className="h-full w-full object-cover" />}
        {phase === 'analyzing' && (
          <div className="absolute inset-0 overflow-hidden bg-black/30">
            <div className="scanline absolute inset-x-0 top-0 h-[10%] bg-gradient-to-b from-transparent via-white/45 to-transparent" />
            <div className="absolute inset-x-0 bottom-4 grid place-items-center">
              <ScanSteps menu={menuMode} />
            </div>
          </div>
        )}
        {phase === 'results' && (
          <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-md">
            <CircleCheck size={13} /> {matches.length} {isMenu ? (matches.length === 1 ? 'dish on this menu' : 'dishes on this menu') : matches.length === 1 ? 'food' : 'foods'} found
          </span>
        )}
      </div>

      {phase === 'results' && (
        <>
          {quality === 'poor' ? (
            <div role="alert" className="mt-4 rounded-3xl bg-warn/10 p-4 text-warn">
              <p className="text-[15px] font-bold">This photo is hard to estimate from</p>
              <p className="mt-1 text-[14px] leading-relaxed">{note || 'It’s too dark, blurred or cropped to judge portions.'} The foods below may be right, but weigh them or retake the photo for better numbers.</p>
              <button onClick={retake} className="mt-3 flex h-10 items-center gap-2 rounded-full bg-surface px-4 text-sm font-semibold text-ink"><RotateCcw size={15} /> Retake photo</button>
            </div>
          ) : quality === 'fair' ? (
            <p className="mt-4 rounded-2xl bg-raised px-4 py-3 text-[14px] leading-relaxed text-silver">Weights are rough: there’s no clear size reference (plate, cutlery, hand) in the photo. Weigh the food, or include the whole plate next time.</p>
          ) : null}
          <p className="mt-4 px-1 text-[14px] font-medium leading-relaxed text-silver">
            Tap the closest match, then weigh. AI identifies the food — calories and nutrients always come from the database record.
            {note && quality !== 'poor' && <span className="mt-1 block text-ink/80">{note}</span>}
          </p>
          {!isMenu && matches.length > 0 && (
            <p className="mt-2 px-1 text-xs leading-relaxed text-dim">
              Want it exact? Shop-bought: <Link to="/barcode" className="font-semibold text-accent">scan its barcode</Link>. Home-made: <Link to="/recipe" className="font-semibold text-accent">use your recipe</Link> — a photo can’t see what went inside. Scans are estimates for general wellness, not medical advice.
            </p>
          )}
          {isMenu && <MenuFits matches={matches} date={date} onPick={(i) => { const m = matches[i]; if (m.candidates[0]) setPick({ food: m.candidates[0], grams: m.item.estimatedGrams || undefined, label: m.item.name, index: i }); }} />}
          {!isMenu && matches.length > 0 && <PlateWeight matches={matches} onLeftovers={(left) => { setMatches((ms) => ms.map((m, k) => { const eaten = Math.max(0, m.item.estimatedGrams - (left[k] ?? 0)); const f = m.item.estimatedGrams ? eaten / m.item.estimatedGrams : 1; return { ...m, item: { ...m.item, estimatedGrams: Math.round(eaten), gramsLow: Math.round(m.item.gramsLow * f), gramsHigh: Math.round(m.item.gramsHigh * f) } }; })); toast('Portions updated: what you ate = plate before − what’s left'); }} onApply={(factor, msg) => { setMatches((ms) => ms.map((m) => ({ ...m, item: { ...m.item, estimatedGrams: Math.round(m.item.estimatedGrams * factor), gramsLow: Math.round((msg ? m.item.gramsLow : m.item.estimatedGrams) * factor), gramsHigh: Math.round((msg ? m.item.gramsHigh : m.item.estimatedGrams) * factor) } }))); toast(msg ?? 'Portions updated from your plate weight'); }} />}
          {!isMenu && <PlateSummary
            matches={matches}
            logged={logged}
            onAddExtra={(food, grams) => withMeal((m, d) => { addEntry({ date: d, meal: m, food, grams, note: 'Cooking fat added to a scanned meal' }); toast(`Added ${grams} g ${splitName(food.name).title.toLowerCase()}`); }, food.id)}
            date={date}
            onLogAll={(rows: PlateRow[], hiddenRows) => withMeal((ml, d) => {
              dropDiaryEntry();
              hiddenRows.forEach((h) => addEntry({ date: d, meal: ml, food: h.food, grams: h.grams, note: h.note }));
              rows.forEach((r, k) => addEntry({ date: d, meal: ml, food: r.food, grams: r.grams, photoId: k === 0 ? photoId : undefined, note: r.confirmed ? 'Weight set by you' : r.suggested ? 'Portion estimated — suggested serving, edit to what you ate' : 'Portion estimated by AI — edit to your real weight' }));
              setLogged((s) => { const n = new Set(s); rows.forEach((r) => n.add(r.index)); return n; });
              toast(`Added to ${MEAL_LABEL(ml)} · ${relativeDay(d)} — tap any to set the real weight`);
            })}
          />}
          <p className="mt-5 px-1 text-[15px] font-semibold">Check each food</p>
          <div className="mt-2 space-y-3">
            {matches.map((m, i) => (
              <ItemCard
                key={i}
                match={m}
                quality={quality}
                done={logged.has(i)}
                onMethod={(method) => setMatches((ms) => ms.map((x, j) => (j === i ? matchItem({ ...x.item, method, kcalCheck: undefined }, custom, useStore.getState().picks) : x)))}
                onPick={(food) => {
                  useStore.getState().rememberPick(pickKey(m.item.name), food.id);
                  sendFeedback([{ aiName: m.item.name, localName: m.item.localName, cuisine: m.item.cuisine, chosenFoodId: food.id, chosenName: food.name, rank: m.candidates.findIndex((c) => c.id === food.id), kind: 'item' }]);
                  setPick({ food, grams: m.item.estimatedGrams || undefined, label: m.item.name, index: i });
                }}
                onLogIngredients={(rows) => {
                  sendFeedback(rows.map((r) => {
                    const ing = m.ingredients.find((x) => x.candidates.some((c) => c.id === r.food.id));
                    return { aiName: ing?.ingredient.name ?? r.food.name, cuisine: m.item.cuisine, chosenFoodId: r.food.id, chosenName: r.food.name, rank: ing ? ing.candidates.findIndex((c) => c.id === r.food.id) : -1, kind: 'ingredient' as const };
                  }));
                  withMeal((ml, d) => {
                    rows.forEach((r, k) => addEntry({ date: d, meal: ml, food: r.food, grams: r.grams, photoId: k === 0 ? photoId : undefined, note: `Part of ${m.item.name}` }));
                    setLogged((s) => new Set(s).add(i));
                    toast(`Added ${rows.length} ingredient${rows.length > 1 ? 's' : ''} from ${m.item.name}`);
                  }, `item${i}`);
                }}
                manualUrl={manualUrl(m.item.searchQueries[0] ?? m.item.name)}
              />
            ))}
          </div>
          <Link to={manualUrl()} className="mt-3 flex h-14 items-center justify-center gap-2 rounded-full bg-surface text-sm font-semibold" style={{ boxShadow: 'var(--shadow)' }}>
            <Search size={16} /> Add something else
          </Link>
          {logged.size > 0 && (
            <button onClick={back} className="btn-primary mt-3 w-full">Done · {logged.size} logged</button>
          )}
        </>
      )}

      {phase === 'label' && label && (
        <div className="mt-4">
          <p className="px-1 text-[14px] font-medium leading-relaxed text-silver">Read from the label. Check the numbers against the pack and fix anything that’s off — then save.</p>
          {label.note && <p className="mt-2 rounded-2xl bg-warn/15 px-4 py-3 text-sm font-medium">{label.note}</p>}
          <div className="card mt-3 p-5">
            <label className="label" htmlFor="lb-name">Product name</label>
            <input id="lb-name" className="field" maxLength={60} placeholder="e.g. Protein yoghurt, strawberry" value={label.name} onChange={(e) => setLabel({ ...label, name: e.target.value })} />
            <p className="label mt-4">Per 100 {label.unit}</p>
            <div className="grid grid-cols-2 gap-2">
              {([['kcal', 'Calories', 'kcal'], ['protein', 'Protein', 'g'], ['carbs', 'Carbs', 'g'], ['sugar', 'of which sugars', 'g'], ['addedSugar', 'incl. added sugars', 'g'], ['fat', 'Fat', 'g'], ['satFat', 'of which saturates', 'g'], ['fiber', 'Fibre', 'g'], ['sodium', 'Sodium', 'mg']] as const).map(([k, l, u]) => (
                <label key={k} className="rounded-2xl bg-raised px-3 py-2">
                  <span className="block text-xs font-semibold text-silver">{l} ({u})</span>
                  <NumField aria-label={l} className="num mt-0.5 w-full bg-transparent text-[17px] font-bold outline-none" placeholder="not on label" value={label.per100[k]} onValue={(v) => setLabel({ ...label, per100: { ...label.per100, [k]: v ?? (k === 'protein' ? 0 : null) } })} />
                </label>
              ))}
            </div>
            <p className="mt-3 text-xs leading-relaxed text-dim">These are the manufacturer’s numbers as printed. Empty boxes weren’t on the label and stay unknown.</p>
            {(() => { const hl = labelHighlights(label.per100 as never, label.unit); return hl.length > 0 && (
              <div className="mt-3 rounded-2xl bg-raised p-3.5">
                <p className="text-[14px] font-semibold">What this label means</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {hl.map((h) => <span key={h.text} className={cx('rounded-full px-2.5 py-1 text-[13px] font-semibold', h.tone === 'good' ? 'bg-accent/10 text-accent' : h.tone === 'watch' ? 'bg-warn/15 text-warn' : 'bg-surface')}>{h.text}</span>)}
                </div>
                <p className="mt-2 text-[13px] text-dim">Per 100 {label.unit}, using the UK traffic-light thresholds. Fine in a balanced day — just good to know.</p>
              </div>
            ); })()}
            {(() => {
              const keep = () => upsertCustomFood({ ...(params.get('barcode') && { ref: params.get('barcode')! }), name: label.name.trim(), category: 'My foods', state: 'na', per100: label.per100, portions: label.servingGrams > 0 ? [{ label: '1 serving', grams: Math.round(label.servingGrams) }] : [], sourceNote: 'Read from a photo of the nutrition label, checked by you' });
              const off = label.name.trim().length < 2;
              return (
                <div className="mt-4 grid gap-2">
                  <button disabled={off} onClick={() => { keep(); toast('Saved to My foods'); }} className="btn-ghost w-full">{off ? 'Add the product name' : 'Save to My foods'}</button>
                  <button disabled={off} onClick={() => { const food = keep(); toast('Saved to My foods. Choose how much you had'); setPick({ food, grams: label.servingGrams > 0 ? Math.round(label.servingGrams) : undefined, label: food.name, index: 0 }); }} className="btn-primary w-full">Save + add to diary</button>
                </div>
              );
            })()}
          </div>
          {logged.size > 0 && <button onClick={back} className="btn-ghost mt-3 w-full">Done</button>}
        </div>
      )}

      {phase === 'unavailable' && (
        <div className="card mt-5 p-5">
          <p className="flex items-center gap-2 font-semibold"><Zap size={18} className="text-accent" /> Photo recognition isn’t set up</p>
          <p className="mt-2 text-sm leading-relaxed text-silver">
            Your photo is saved. Automatic identification switches on once the app’s server is set up. Meanwhile, pick the food yourself — it only takes a moment.
          </p>
          <div className="mt-4 grid gap-2">
            <Link to={manualUrl()} className="btn-primary">Pick food manually</Link>
          </div>
        </div>
      )}

      {phase === 'signin' && (
        <div className="card mt-5 p-5">
          <p className="text-[17px] font-bold">Sign in to use AI scans</p>
          <p className="mt-1 text-sm text-silver">Free accounts get 3 AI scans a day. Your photo is saved — or pick the food yourself, always free.</p>
          <div className="mt-4"><SignInButtons /></div>
          <Link to={manualUrl()} className="btn-ghost mt-2 w-full">Pick food manually</Link>
        </div>
      )}

      {phase === 'premium' && (
        <div className="card mt-5 p-5">
          <p className="flex items-center gap-2 text-[17px] font-bold"><ScanLine size={18} className="text-accent" /> You’re out of AI scans</p>
          <p className="mt-2 text-sm leading-relaxed text-silver">{error || 'More AI scans come with Plus.'} Picking the food yourself is always free.</p>
          <div className="mt-4 grid gap-2">
            <Link to="/premium" className="btn-primary"><Crown size={17} /> {NATIVE ? 'See what Plus adds' : 'Upgrade to Plus — $8.99/month'}</Link>
            <Link to={manualUrl()} className="btn-ghost">Pick food manually</Link>
          </div>
        </div>
      )}

      {phase === 'limit' && (
        <div className="card mt-5 p-5">
          <p className="font-semibold">Monthly photo scans used up</p>
          <p className="mt-1 text-sm text-silver">{error} Your scans reset on the 1st. You can still pick the food yourself.</p>
          <div className="mt-4 grid gap-2">
            <Link to={manualUrl()} className="btn-primary">Pick food manually</Link>
            <Link to="/premium" className="btn-ghost">See plans</Link>
          </div>
        </div>
      )}

      {phase === 'diary' && (
        <div className="card mt-5 p-5">
          {(() => { const saved = useStore.getState().entries.some((e) => e.photoId === photoId); return (<>
          <p className="font-semibold">{saved ? 'Saved to your photo diary' : 'Choose a meal to save this photo'}</p>
          <p className="mt-1 text-sm text-silver">No numbers needed. If you’d like the nutrition for this meal, the AI can analyse it now.</p>
          <div className="mt-4 grid gap-2">
            {saved ? <button onClick={back} className="btn-primary">Done</button> : <button onClick={() => withMeal((m, d) => photoId && addEntry({ date: d, meal: m, food: PHOTO_ONLY, grams: 1, photoId, note: 'Photo diary' }))} className="btn-primary">Choose meal</button>}
            <button onClick={() => { haptic(); void analyse(null, undefined, lastTry.current?.photoId); }} className="btn-ghost"><ScanSearch size={17} /> Analyse it with AI</button>
          </div>
          </>); })()}
        </div>
      )}

      {phase === 'error' && (
        <div className="card mt-5 p-5">
          <p className="font-semibold">Couldn’t identify this one</p>
          <p className="mt-1 text-sm text-silver">{error}</p>
          <div className="mt-4 grid gap-2">
            {retryable && lastTry.current && (
              <button onClick={() => { haptic(); void analyse(null, lastTry.current?.text, lastTry.current?.photoId); }} className="btn-primary"><RotateCcw size={17} /> Try again</button>
            )}
            <Link to={manualUrl()} className={retryable ? 'btn-ghost' : 'btn-primary'}>Pick food manually</Link>
            <button onClick={retake} className="btn-ghost">Try another photo</button>
          </div>
        </div>
      )}

      <FoodSheet
        food={pick?.food ?? null}
        date={date}
        preset={pick ? { photoId, aiEstimate: pick.grams } : undefined}
        onClose={() => setPick(null)}
        onSaved={() => { dropDiaryEntry(); if (pick) setLogged((s) => new Set(s).add(pick.index)); }}
        onSwitchFood={(f) => setPick((p) => (p ? { ...p, food: f } : p))}
      />
    </div>
  );
}

function ItemCard({ match, done, quality, onPick, onMethod, manualUrl, onLogIngredients }: { match: MatchedItem; done: boolean; quality: 'good' | 'fair' | 'poor'; onPick: (f: Food) => void; onMethod: (m: CookingMethod) => void; manualUrl: string; onLogIngredients: (rows: { food: Food; grams: number }[]) => void }) {
  const { item, candidates } = match;
  const [open, setOpen] = useState(false);
  const hasIngredients = match.ingredients.length > 0;
  const [mode, setMode] = useState<'dish' | 'ingredients'>('dish');
  const shown = open ? candidates : candidates.slice(0, 2);
  const sub = useMemo(() => [item.localName && item.localName !== item.name ? item.localName : '', item.cuisine].filter(Boolean).join(' · '), [item]);
  return (
    <div className={cx('card p-4 transition', done && 'opacity-60')}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-semibold leading-snug">{item.name}</p>
          {sub && <p className="mt-0.5 text-xs font-medium text-silver">{sub}</p>}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {item.confidence !== 'high' && <span className={cx('rounded-full px-2.5 py-1 text-[13px] font-semibold', item.confidence === 'low' ? 'bg-warn/15 text-warn' : 'bg-raised text-silver')} title="How sure the AI is about what this food is">{item.confidence === 'low' ? 'Food: not sure — check' : 'Food: fairly sure'}</span>}
          {item.estimatedGrams > 0 && <span className="rounded-full border border-dashed border-silver/50 px-2.5 py-1 text-[13px] font-medium text-silver" title="AI estimate from the photo — weigh it for the real number">~{item.estimatedGrams} g</span>}
          {done && <span className="grid h-7 w-7 place-items-center rounded-full bg-accent text-white"><Check size={15} strokeWidth={3} /></span>}
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[13px] text-silver">
        <label className="flex items-center gap-1.5 rounded-full bg-raised py-1 pl-3 pr-1.5">
          <span className="font-medium">Cooked:</span>
          <select aria-label={`How ${item.name} was cooked`} value={item.method} onChange={(e) => { haptic(); onMethod(e.target.value as CookingMethod); }} className="bg-transparent font-semibold text-ink outline-none">
            {COOKING_METHODS.map((m) => <option key={m} value={m}>{m === 'none' ? 'not cooked / n/a' : m}</option>)}
          </select>
        </label>
        {item.estimatedGrams > 0 && item.gramsHigh > item.gramsLow && (
          <span title="Likely range from the photo">{item.size} portion · likely {item.gramsLow}–{item.gramsHigh} g</span>
        )}
        {(() => { const pc = portionConfidence(item, quality); return (
          <span className={cx('rounded-full px-2.5 py-0.5 font-semibold', pc === 'good' ? 'bg-accent/10 text-accent' : pc === 'rough' ? 'bg-raised text-silver' : 'bg-warn/15 text-warn')} title="How sure the estimate of the amount is (separate from what the food is)">
            Amount: {pc === 'good' ? 'good estimate' : pc === 'rough' ? 'rough — weigh if you can' : 'unsure — please weigh'}
          </span>
        ); })()}
        {match.learned && <span className="rounded-full bg-accent/10 px-2.5 py-0.5 font-semibold text-accent">{match.learned === 'mine' ? 'Your usual pick' : 'Most people pick this'}</span>}
      </div>

      {candidates[0] && item.estimatedGrams > 0 && <div className="mt-2.5"><p className="num text-[15px] font-bold">{energy(part({ food: candidates[0], grams: item.estimatedGrams }, 'kcal'))}</p><MacroSplit r={{ food: candidates[0], grams: item.estimatedGrams }} /></div>}

      {hasIngredients && (
        <div className="mt-3">
          <Segmented full value={mode} onChange={(m) => { haptic(); setMode(m); }} options={[{ value: 'dish', label: 'Whole dish' }, { value: 'ingredients', label: `By ingredient (${match.ingredients.length})` }]} />
        </div>
      )}

      {mode === 'ingredients' ? (
        <IngredientList match={match} onLog={onLogIngredients} />
      ) : candidates.length > 0 ? (
        <div className="-mx-2 mt-2">
          {shown.map((f) => {
            const { title, detail } = splitName(f.name);
            return (
              <button key={f.id} onClick={() => onPick(f)} className="flex w-full items-center gap-3 rounded-2xl p-2 text-left transition active:bg-raised/70">
                <FoodVisual name={f.name} category={f.category} fdcId={f.fdcId} size={42} />
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug">{title}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 truncate text-[13px] font-medium text-silver">
                    <StateBadge state={f.state} />
                    <AllergyTag food={f} />
                    {detail && <span className="truncate">· {detail}</span>}
                  </p>
                </div>
                <div className="text-right">
                  <p className="num text-[15px] font-bold leading-none">{f.per100.kcal != null ? fmt(energyNum(f.per100.kcal)) : '–'}<span className="text-[13px] text-silver"> {energyUnit()}</span></p>
                  <p className="num mt-0.5 text-[13px] text-dim">per 100 g</p>
                </div>
                <ChevronRight size={15} className="text-dim" />
              </button>
            );
          })}
          {candidates.length > 2 && (
            <button onClick={() => setOpen((o) => !o)} className="ml-2 mt-1 text-xs font-semibold text-accent">
              {open ? 'Fewer matches' : `${candidates.length - 2} more matches`}
            </button>
          )}
        </div>
      ) : (
        <p className="mt-2 text-sm text-silver">Not in our databases yet.</p>
      )}
      <Link to={manualUrl} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-silver">
        <Search size={13} /> Search other matches
      </Link>
    </div>
  );
}

/** Full-screen camera with a live viewfinder. Falls back to the system camera/gallery picker. */
function Camera({ onClose, onCapture, onCaptureMany, mode, onMode, onBarcode, onMenuUrl, onHistory }: { onHistory?: () => void; onClose: () => void; onCapture: (b: Blob) => void; onCaptureMany?: (bs: Blob[]) => void; mode: 'food' | 'label' | 'menu'; onMode: (m: 'food' | 'label' | 'menu') => void; onBarcode: () => void; onMenuUrl: (url: string) => void }) {
  const [linkOpen, setLinkOpen] = useState(false);
  const [link, setLink] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const captureRef = useRef<HTMLInputElement>(null);
  const [live, setLive] = useState<'starting' | 'on' | 'off'>('starting');
  // Why the live camera isn't available, so we can say how to fix it.
  const [why, setWhy] = useState<'blocked' | 'none' | 'unsupported' | null>(null);
  const [torch, setTorch] = useState<{ supported: boolean; on: boolean }>({ supported: false, on: false });
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    let cancelled = false;
    const stop = () => { streamRef.current?.getTracks().forEach((t) => t.stop()); streamRef.current = null; };
    const start = async () => {
      if (!navigator.mediaDevices?.getUserMedia || !window.isSecureContext) { setWhy('unsupported'); setLive('off'); return; }
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1440 } }, audio: false });
        if (cancelled) { s.getTracks().forEach((t) => t.stop()); return; }
        stop();
        streamRef.current = s;
        const v = videoRef.current;
        if (v) {
          v.srcObject = s;
          await v.play().catch(() => undefined);
        }
        const track = s.getVideoTracks()[0];
        const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean };
        setTorch({ supported: !!caps.torch, on: false });
        setWhy(null);
        setLive('on');
      } catch (e) {
        const name = (e as DOMException)?.name;
        setWhy(name === 'NotAllowedError' || name === 'SecurityError' ? 'blocked' : name === 'NotFoundError' || name === 'OverconstrainedError' ? 'none' : 'unsupported');
        setLive('off');
      }
    };
    void start();
    // Phones stop the camera when the app goes to the background (the feed turns black on return): restart it.
    const onVis = () => {
      if (document.visibilityState === 'hidden') stop();
      else if (!cancelled && !streamRef.current?.active) { setLive('starting'); void start(); }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      stop();
    };
  }, []);

  // Menu mode: spot a table QR code in the live picture (where the browser can read QR codes).
  useEffect(() => {
    if (mode !== 'menu' || live !== 'on') return;
    const BD = (window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => { detect: (v: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;
    if (!BD) return;
    let stop = false; let det: InstanceType<typeof BD>;
    try { det = new BD({ formats: ['qr_code'] }); } catch { return; }
    const tick = async () => {
      if (stop || !videoRef.current?.videoWidth) return;
      try {
        const found = (await det.detect(videoRef.current)).map((c) => c.rawValue).find((v) => /^https:\/\//i.test(v));
        if (found) { stop = true; haptic([10, 30, 10]); onMenuUrl(found); }
      } catch { /* keep looking */ }
    };
    const t = setInterval(() => void tick(), 700);
    return () => { stop = true; clearInterval(t); };
  }, [mode, live, onMenuUrl]);

  async function toggleTorch() {
    const track = streamRef.current?.getVideoTracks()[0];
    if (!track) return;
    try {
      await track.applyConstraints({ advanced: [{ torch: !torch.on } as MediaTrackConstraintSet] });
      setTorch((t) => ({ ...t, on: !t.on }));
    } catch { setTorch({ supported: false, on: false }); }
  }

  function shoot() {
    const v = videoRef.current;
    // Not ready yet (or the feed stopped): use the phone's own camera instead of doing nothing.
    if (!v || !v.videoWidth) { captureRef.current?.click(); return; }
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    c.toBlob((b) => (b ? onCapture(b) : captureRef.current?.click()), 'image/jpeg', 0.9);
  }

  return (
    <div className="fixed inset-0 z-50 bg-black text-white">
      <video ref={videoRef} playsInline muted autoPlay className={cx('absolute inset-0 h-full w-full object-cover transition-opacity', live === 'on' ? 'opacity-100' : 'opacity-0')} />

      {/* Framing guide */}
      {live === 'on' && (
        <div className="pointer-events-none absolute inset-x-8 top-[18%] bottom-[30%]">
          {['left-0 top-0 border-l-[3px] border-t-[3px] rounded-tl-3xl', 'right-0 top-0 border-r-[3px] border-t-[3px] rounded-tr-3xl', 'left-0 bottom-0 border-l-[3px] border-b-[3px] rounded-bl-3xl', 'right-0 bottom-0 border-r-[3px] border-b-[3px] rounded-br-3xl'].map((c) => (
            <span key={c} className={cx('absolute h-10 w-10 border-white/90', c)} />
          ))}
        </div>
      )}

      <div className="absolute inset-x-0 top-0 z-10 flex items-center justify-between px-5" style={{ paddingTop: 'max(env(safe-area-inset-top), 1.25rem)' }}>
        <button onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full bg-black/45 backdrop-blur-md" aria-label="Close camera"><X size={20} /></button>
        <span className="flex items-center gap-1.5 rounded-full bg-black/45 px-3.5 py-2 text-xs font-semibold backdrop-blur-md"><Focus size={13} /> {mode === 'label' ? 'Fit the nutrition table in the frame' : mode === 'menu' ? 'Snap the menu or its QR code' : 'Fit the whole plate in the frame'}</span>
        {torch.supported ? (
          <button onClick={() => void toggleTorch()} className={cx('grid h-11 w-11 place-items-center rounded-full backdrop-blur-md', torch.on ? 'bg-white text-black' : 'bg-black/45')} aria-label={torch.on ? 'Turn flash off' : 'Turn flash on'} aria-pressed={torch.on}><Zap size={19} /></button>
        ) : <span className="w-11" />}
      </div>
      {onHistory && (
        <div className="pointer-events-none absolute inset-x-0 z-10 flex justify-center" style={{ top: 'calc(max(env(safe-area-inset-top), 1.25rem) + 3.5rem)' }}>
          <button onClick={onHistory} data-testid="scan-history-open" className="pointer-events-auto flex h-9 items-center gap-1.5 rounded-full bg-black/45 px-3.5 text-[13px] font-semibold text-white backdrop-blur-md"><HistoryIcon size={14} /> Scan history</button>
        </div>
      )}

      {live === 'off' && (
        <div className="absolute inset-0 grid place-items-center px-8 text-center">
          <div>
            <p className="text-lg font-semibold">{why === 'blocked' ? 'Camera access is off' : 'Take a photo of your food'}</p>
            <p className="mt-2 text-sm leading-relaxed text-white/75">
              {why === 'blocked'
                ? 'You can still use your phone’s camera below. To use the live camera here: on iPhone, Settings → Safari → Camera → Allow (or tap “aA” in the address bar → Website Settings); on Android, tap the lock icon by the address → Permissions → Camera → Allow. Then reopen this screen.'
                : why === 'none' ? 'No camera was found. Choose a photo you already have instead.'
                : 'Use your camera or choose a photo you already have.'}
            </p>
            <button onClick={() => captureRef.current?.click()} className="mt-6 h-14 w-full rounded-full bg-white font-semibold text-black">Open camera</button>
            <button onClick={() => fileRef.current?.click()} className="mt-2 h-12 w-full rounded-full bg-white/15 font-semibold text-white">Choose from library</button>
          </div>
        </div>
      )}

      {linkOpen && (
        <div className="absolute inset-0 z-10 flex items-end bg-black/60" onClick={() => setLinkOpen(false)}>
          <div className="w-full rounded-t-[28px] bg-bg p-5 text-ink" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 1.25rem)' }} onClick={(e) => e.stopPropagation()}>
            <p className="text-lg font-bold">Menu from a QR code or link</p>
            <p className="mt-1 text-sm text-silver">Point your phone’s camera app at the table QR code, copy the link it opens, and paste it here. Or paste any online menu link.</p>
            <input type="url" inputMode="url" autoFocus className="field mt-3" placeholder="https://…" value={link} onChange={(e) => setLink(e.target.value)} aria-label="Menu link" />
            <button disabled={!/^https:\/\/\S+\.\S+/.test(link.trim())} onClick={() => { setLinkOpen(false); onMenuUrl(link.trim()); }} className="btn-primary mt-3 w-full">Read this menu</button>
          </div>
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0" style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 2rem)' }}>
      <ScansLeft />
      {mode === 'menu' && (
        <div className="mb-3 flex justify-center"><button onClick={() => setLinkOpen(true)} className="rounded-full bg-white/15 px-4 py-2 text-sm font-semibold backdrop-blur-md">QR code or menu link</button></div>
      )}
      <div className="mx-auto mb-5 grid max-w-md grid-cols-5 gap-1.5 px-3">
        {([['food', 'Food', ScanLine], ['barcode', 'Barcode', ScanBarcode], ['label', 'Label', ScanText], ['menu', 'Menu', BookOpen], ['library', 'Library', ImagePlus]] as const).map(([m, label, Icon]) => {
          const on = m === mode;
          return (
            <button
              key={m}
              onClick={() => (m === 'barcode' ? onBarcode() : m === 'library' ? fileRef.current?.click() : onMode(m))}
              className={cx('flex flex-col items-center gap-1 rounded-2xl py-2.5 text-[13px] font-semibold backdrop-blur-md transition active:scale-95', on ? 'bg-white text-black' : 'bg-black/45 text-white')}
              aria-pressed={on}
            >
              <Icon size={19} /> {label}
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between px-10">
        <span className="w-12" />
        <button
          onClick={() => (live === 'on' ? shoot() : captureRef.current?.click())}
          className="grid h-20 w-20 place-items-center rounded-full border-4 border-white/90 transition active:scale-95"
          aria-label="Take photo"
        >
          <span className="h-[62px] w-[62px] rounded-full bg-white" />
        </button>
        <span className="w-12" />
      </div>
      </div>

      <input ref={fileRef} type="file" accept="image/*" multiple={mode === 'food'} hidden onChange={(e) => { const fs = Array.from(e.target.files ?? []); if (fs.length > 1 && onCaptureMany) onCaptureMany(fs.slice(0, 6)); else if (fs[0]) onCapture(fs[0]); e.target.value = ''; }} />
      <input ref={captureRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => e.target.files?.[0] && onCapture(e.target.files[0])} />
    </div>
  );
}

/** Confirm or correct each ingredient of a mixed dish and enter its weight. */
function IngredientList({ match, onLog }: { match: MatchedItem; onLog: (rows: { food: Food; grams: number }[]) => void }) {
  const [rows, setRows] = useState(() =>
    match.ingredients.map((m) => ({ ing: m.ingredient, options: m.candidates, choice: 0, grams: '', on: true })),
  );
  const update = (i: number, patch: Partial<(typeof rows)[number]>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const ready = rows.filter((r) => r.on && r.options[r.choice] && Number(r.grams) > 0);
  const total = ready.reduce((sum, r) => sum + (r.options[r.choice].per100.protein * Number(r.grams)) / 100, 0);
  return (
    <div className="mt-3 space-y-2">
      <p className="text-[13px] text-silver">Untick what isn’t in your dish, pick the closest match and enter what you used (edible weight).</p>
      {rows.map((r, i) => {
        const food = r.options[r.choice];
        return (
          <div key={i} className={cx('rounded-2xl bg-raised/70 p-3 transition', !r.on && 'opacity-45')}>
            <div className="flex items-center gap-2">
              <input type="checkbox" checked={r.on} onChange={(e) => update(i, { on: e.target.checked })} className="h-5 w-5 shrink-0 accent-[rgb(var(--accent))]" aria-label={`Include ${r.ing.name}`} />
              <p className="flex-1 text-sm font-semibold">{r.ing.name}{!r.ing.visible && <span className="ml-1.5 rounded-full bg-warn/15 px-1.5 py-0.5 text-[13px] font-semibold text-warn">often hidden</span>}</p>
              <div className="relative w-24">
                <input inputMode="decimal" value={r.grams} onChange={(e) => update(i, { grams: typed(e.target.value) })} placeholder="0" disabled={!r.on} className="field !h-10 pr-7 text-right font-semibold" aria-label={`${r.ing.name} grams`} />
                <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-silver">g</span>
              </div>
            </div>
            {r.on && (food ? (
              <select value={r.choice} onChange={(e) => update(i, { choice: Number(e.target.value) })} className="mt-2 w-full truncate rounded-xl bg-surface px-3 py-2 text-xs" aria-label={`Database match for ${r.ing.name}`}>
                {r.options.map((o, j) => <option key={o.id} value={j}>{splitName(o.name).title} — {fmt(o.per100.protein, 1)} g/100 g</option>)}
              </select>
            ) : (
              <p className="mt-2 text-xs text-dim">No database match yet — add it separately with search.</p>
            ))}
          </div>
        );
      })}
      <button onClick={() => { haptic(12); onLog(ready.map((r) => ({ food: r.options[r.choice], grams: Number(r.grams) }))); }} disabled={!ready.length} className="btn-primary mt-1 w-full !h-12 text-sm">
        {ready.length ? `Add ${ready.length} ingredient${ready.length > 1 ? 's' : ''} · ${fmt(total, 1)} g protein` : 'Enter at least one weight'}
      </button>
    </div>
  );
}

/**
 * The whole plate at a glance: every food found, with totals from the best database match
 * and the AI's portion estimate. Clearly an estimate until the person weighs each food.
 */
type Amount = 'none' | 'little' | 'usual' | 'lot';
const AMOUNT_LABEL: Record<Amount, string> = { none: 'None', little: 'A little', usual: 'Usual', lot: 'A lot' };

type PlateRow = { food: Food; grams: number; index: number; confirmed: boolean; suggested: boolean };

function PlateSummary({ matches, logged, date, onLogAll, onAddExtra }: { matches: MatchedItem[]; logged: Set<number>; date: string; onLogAll: (rows: PlateRow[], hidden: { food: Food; grams: number; note: string }[]) => void; onAddExtra: (food: Food, grams: number) => void }) {
  const [extras, setExtras] = useState<string[]>([]);
  // Where the food was made sets the default for hidden extras: restaurants and street food usually use more oil.
  const [where, setWhere] = useState<'home' | 'out'>('home');
  const [amount, setAmount] = useState<Record<string, Amount>>({});
  const hidden = matches.flatMap((m, i) => (logged.has(i) ? [] : m.hidden.map((h, k) => ({ key: `${i}:${k}`, index: i, dish: m.item.name, ...h }))));
  // Nothing is added unless the person says so: a photo can't show oil or butter, so we ask, never assume.
  const amountOf = (key: string): Amount => amount[key] ?? 'none';
  const hiddenGrams = (h: (typeof hidden)[number], a: Amount = amountOf(h.key)) => (a === 'none' ? 0 : h.extra[a]);
  // Grams taken from the portion coach (not weighed, so still an estimate).
  const [suggested, setSuggested] = useState<Set<number>>(new Set());
  // Grams the person typed in, by food; anything not typed is still the AI's estimate.
  const [set, setSet] = useState<Record<number, number>>({});
  const rows = matches.map((m, index) => ({ index, name: m.item.name, food: m.candidates[0], grams: set[index] ?? m.item.estimatedGrams, confirmed: set[index] != null && !suggested.has(index), suggested: suggested.has(index) }));
  const usable = rows.filter((r) => r.food && r.grams > 0) as (PlateRow & { name: string })[];
  const plan = usePortionPlan(usable.filter((r) => !suggested.has(r.index)).length === usable.length ? usable : null, date);
  const [frozen, setFrozen] = useState<typeof plan>(null);
  // Once anything is logged, the day's totals include this plate, so the advice would shift — hide it.
  const shownPlan = logged.size ? null : suggested.size ? frozen ?? plan : plan;
  const t = usable.reduce((a, r) => {
    const k = r.grams / 100;
    return { kcal: a.kcal + (r.food.per100.kcal ?? 0) * k, protein: a.protein + r.food.per100.protein * k, carbs: a.carbs + (r.food.per100.carbs ?? 0) * k, fat: a.fat + (r.food.per100.fat ?? 0) * k };
  }, { kcal: 0, protein: 0, carbs: 0, fat: 0 });
  for (const h of hidden) {
    const k = hiddenGrams(h) / 100;
    t.kcal += (h.food.per100.kcal ?? 0) * k; t.protein += h.food.per100.protein * k; t.carbs += (h.food.per100.carbs ?? 0) * k; t.fat += (h.food.per100.fat ?? 0) * k;
  }
  // Likely range: weights you entered are exact; AI weights use their range; hidden extras go from a little to a lot.
  const kcalAt = (side: 'low' | 'high') => usable.reduce((a, r) => {
    const m = matches[r.index].item;
    const g = r.confirmed || !m.gramsHigh ? r.grams : side === 'low' ? m.gramsLow : m.gramsHigh;
    return a + ((r.food.per100.kcal ?? 0) * g) / 100;
  }, 0) + hidden.reduce((a, h) => a + ((h.food.per100.kcal ?? 0) * (amount[h.key] != null || side === 'low' ? hiddenGrams(h) : h.extra.lot)) / 100, 0);
  const lowK = Math.round(kcalAt('low')), highK = Math.round(kcalAt('high'));
  const todo = usable.filter((r) => !logged.has(r.index));
  const missing = rows.length - usable.length;
  if (!usable.length) return null;
  return (
    <div className="card mt-4 p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[17px] font-bold">Whole plate</p>
        <span className="rounded-full border border-dashed border-silver/60 px-2.5 py-1 text-[13px] font-semibold text-silver">{usable.length && usable.every((r) => r.confirmed) ? 'Your weights' : 'Estimate'}</span>
      </div>
      <div className="mt-3 grid grid-cols-4 gap-2 text-center">
        {([['Calories', t.kcal, ''], ['Protein', t.protein, 'g'], ['Carbs', t.carbs, 'g'], ['Fat', t.fat, 'g']] as const).map(([l, v, u]) => (
          <div key={l} className="rounded-2xl bg-raised py-3">
            <p className="num text-[17px] font-extrabold">{fmt(v)}{u}</p>
            <p className="text-xs text-silver">{l}</p>
          </div>
        ))}
      </div>
      {highK - lowK >= 40 && <p className="num mt-2 text-center text-[13px] text-silver">Likely between {fmt(lowK)} and {energy(highK)} — weigh the food or answer below to narrow it.</p>}
      <ul className="mt-3 space-y-1.5">
        {rows.map((r) => (
          <li key={r.index} className="py-1 text-[14px]">
            <div className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 flex-1 items-center gap-1.5"><span className="truncate font-medium">{logged.has(r.index) && <Check size={14} strokeWidth={3} className="mr-1 inline text-accent" />}{r.name}</span>{r.food && <AllergyTag food={r.food} />}</span>
            {r.food ? (
              <>
                <label className={cx('flex shrink-0 items-center rounded-xl px-2 py-1', r.confirmed ? 'bg-accent/10 text-accent' : 'border border-dashed border-silver/50 text-silver')} title={r.confirmed ? 'Weight you entered' : 'AI estimate — tap to enter the real weight'}>
                  {!r.confirmed && <span className="mr-0.5">~</span>}
                  <NumField max={6} aria-label={`Grams of ${r.name}`} disabled={logged.has(r.index)} value={r.grams || undefined} onValue={(v) => { const g = v ?? 0; setSet((s) => ({ ...s, [r.index]: g })); setSuggested((x) => { const n = new Set(x); n.delete(r.index); return n; }); }} className="num w-11 bg-transparent text-right font-semibold outline-none" />
                  <span className="ml-0.5">g</span>
                </label>
                <span className="num w-[70px] shrink-0 text-right text-silver">{energy(((r.food.per100.kcal ?? 0) * r.grams) / 100)}</span>
              </>
            ) : <span className="shrink-0 text-silver">pick a match below</span>}
            </div>
            {r.food && r.grams > 0 && <MacroSplit r={r} main={mainFor(r, usable)} />}
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs leading-relaxed text-dim">
        Nutrition comes from the food database. Weights marked ~ are the AI’s guess from the photo — a photo can’t weigh food. Tap a weight to enter the real one.{missing > 0 ? ` ${missing} food${missing > 1 ? 's' : ''} need a match first.` : ''}{usable.some((r) => r.food.per100.kcal == null) ? ' Some matches have no calorie value in their source, so the total may be low.' : ''}
      </p>
      {shownPlan && (
        <PortionCoach
          plan={shownPlan}
          applied={suggested.size > 0}
          onApply={(prs: PortionRow[]) => {
            haptic();
            setFrozen(shownPlan);
            const ch = prs.filter((x) => x.to !== x.from && !logged.has(x.index));
            setSet((s) => ({ ...s, ...Object.fromEntries(ch.map((x) => [x.index, x.to])) }));
            setSuggested(new Set(ch.map((x) => x.index)));
            toast('Suggested portions set — change any weight to what you actually eat');
          }}
        />
      )}
      {hidden.length > 0 && (
        <div className="mt-4 rounded-2xl bg-raised p-3.5">
          <p className="text-[14px] font-semibold">What the photo can’t see</p>
          <p className="text-xs leading-relaxed text-silver">Oil, butter, sugar and sauces change calories a lot but don’t show in photos. Pick the closest — it’s counted in the total above.</p>
          <div className="mt-2.5">
            <Segmented<'home' | 'out'> full value={where} onChange={(v) => { haptic(); setWhere(v); setAmount({}); }} options={[{ value: 'home', label: 'Home-made' }, { value: 'out', label: 'Restaurant / street food' }]} />
          </div>
          <ul className="mt-3 space-y-3">
            {hidden.map((h) => (
              <li key={h.key}>
                <p className="text-[14px] font-medium">{h.extra.name} <span className="text-silver">in {h.dish.toLowerCase()}</span></p>
                <div className="mt-1.5 grid grid-cols-4 gap-1.5" role="radiogroup" aria-label={`How much ${h.extra.name}`}>
                  {(['none', 'little', 'usual', 'lot'] as const).map((a) => (
                    <button key={a} role="radio" aria-checked={amountOf(h.key) === a} onClick={() => { haptic(); setAmount((x) => ({ ...x, [h.key]: a })); }}
                      className={cx('rounded-xl px-1 py-2 text-center text-[13px] font-semibold leading-tight transition', amountOf(h.key) === a ? 'bg-ink text-bg' : 'bg-surface text-ink')}>
                      {AMOUNT_LABEL[a]}<span className="block font-normal opacity-75">{hiddenGrams(h, a)} g</span>
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {hidden.length === 0 && <div className="mt-4 rounded-2xl bg-raised p-3.5">
        <p className="text-[14px] font-semibold">Cooked with oil or butter?</p>
        <p className="text-xs text-silver">Photos can’t see it, and it’s the most common reason scans come out too low.</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          {([['1 tsp oil', 'oil olive', 5], ['1 tbsp oil', 'oil olive', 14], ['Butter', 'butter salted', 10]] as const).map(([label, q, g]) => {
            const done = extras.includes(label);
            return (
              <button key={label} disabled={done} onClick={() => { const f = searchFoods(q, { limit: 1 })[0]; if (!f) return; haptic(); onAddExtra(f, g); setExtras((x) => [...x, label]); }} className={cx('chip !h-9 !bg-surface text-[14px]', done && '!text-accent')}>
                {done ? <Check size={14} strokeWidth={3} /> : '+'} {label} · {g} g
              </button>
            );
          })}
        </div>
      </div>}
      {todo.length > 0 && (
        <button onClick={() => {
          haptic([10, 30, 10]);
          onLogAll(todo, hidden.filter((h) => hiddenGrams(h) > 0).map((h) => ({ food: h.food, grams: hiddenGrams(h), note: `Hidden extra in ${h.dish} — your answer (${AMOUNT_LABEL[amountOf(h.key)].toLowerCase()})` })));
        }} className="btn-primary mt-4 w-full">Log whole plate · {energy(t.kcal)}</button>
      )}
    </div>
  );
}

/** Portion suggestion for this plate against what's left of the day (null without targets). */
function usePortionPlan(rows: (PlateRow & { name: string })[] | null, date: string) {
  const profile = useStore((s) => s.profile);
  const { totals, goal } = useDay(date);
  const targets = useDayTargets(date, goal);
  const key = rows?.map((r) => `${r.index}:${r.food.id}:${r.grams}`).join('|') ?? '';
  return useMemo(() => {
    if (!rows?.length || !profile) return null;
    const t = targets;
    if (!t) return null;
    const hour = date === todayKey() ? new Date().getHours() : 13;
    return suggestPortions({
      items: rows.map((r) => ({ index: r.index, name: r.name, grams: r.grams, per100: r.food.per100 })),
      targets: { kcal: t.kcal, protein: t.protein },
      eaten: { kcal: totals.kcal, protein: totals.protein },
      hour, goals: profile.goals ?? (profile.goal ? [profile.goal] : []), pregnant: profile.pregnant,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, profile, targets, totals, date]);
}

/** What the scan is doing right now, so the wait feels short and clear. */
function ScanSteps({ menu }: { menu: boolean }) {
  const steps = menu ? ['Loading menu', 'Reading the dishes', 'Matching nutrition records', 'Almost there'] : ['Loading photo', 'Spotting each food', 'Estimating portions', 'Matching nutrition records'];
  const [i, setI] = useState(0);
  useEffect(() => { const t = setInterval(() => setI((n) => Math.min(n + 1, steps.length - 1)), 1500); return () => clearInterval(t); }, [steps.length]);
  return (
    <div className="flex items-center gap-2 rounded-full bg-black/65 px-4 py-2.5 text-sm font-semibold text-white backdrop-blur-md" role="status">
      <Loader2 size={16} className="animate-spin" /> {steps[i]}…
    </div>
  );
}

/**
 * A camera can't weigh food. If you weighed the whole plate (minus the empty plate), enter it
 * and the AI's estimates are scaled to match, keeping its split between the foods.
 */
function PlateWeight({ matches, onApply, onLeftovers }: { matches: MatchedItem[]; onApply: (factor: number, msg?: string) => void; onLeftovers: (gramsLeft: number[]) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const after = useRef<HTMLInputElement>(null);
  const readLeft = async (file?: File) => {
    if (!file) return;
    setBusy(true); setErr('');
    try {
      const img = await resizeImage(file).catch(() => file);
      onLeftovers(await recognizeLeftovers(img, matches.map((m) => ({ name: m.item.name, grams: m.item.estimatedGrams || 0 }))));
    } catch (e) { setErr(plainError(e, 'Couldn’t read that photo. Try again.')); }
    finally { setBusy(false); if (after.current) after.current.value = ''; }
  };
  const [g, setG] = useState('');
  const est = matches.reduce((a, m) => a + (m.item.estimatedGrams || 0), 0);
  if (!est) return null;
  const n = Number(g);
  return (
    <div className="mt-3 rounded-2xl bg-raised px-4 py-3 text-sm">
      {!open ? (
        <>
          <button onClick={() => setOpen(true)} className="w-full text-left font-semibold text-accent">Weighed your food? Enter the total for exact portions →</button>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-silver">Didn’t finish it? I ate:</span>
            {([['¾', 0.75], ['½', 0.5], ['¼', 0.25]] as const).map(([l, f]) => (
              <button key={l} onClick={() => { onApply(f, `Portions set to ${l} of the plate`); }} className="chip !h-8 !px-3">{l}</button>
            ))}
            <span className="text-silver">or</span>
            <button disabled={busy} onClick={() => after.current?.click()} className="chip !h-8 !px-3">{busy ? <><Loader2 size={14} className="animate-spin" /> Loading…</> : 'Photo what’s left'}</button>
            <input ref={after} type="file" accept="image/*" capture="environment" className="hidden" aria-label="Photo of what’s left" onChange={(e) => void readLeft(e.target.files?.[0])} />
          </div>
          {err && <p className="mt-1.5 text-[13px] text-danger">{err}</p>}
        </>
      ) : (
        <>
          <p className="font-semibold">Total weight of the food (without the plate)</p>
          <p className="mt-0.5 text-silver">The AI estimated about {Math.round(est)} g in total. We’ll keep its split between the foods.</p>
          <div className="mt-2 flex gap-2">
            <div className="relative flex-1"><input inputMode="decimal" className="field pr-10" value={g} onChange={(e) => setG(typed(e.target.value).slice(0, 6))} aria-label="Total food weight in grams" /><span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-silver">g</span></div>
            <button disabled={!(n >= 10 && n <= 5000)} onClick={() => { onApply(n / est); setOpen(false); setG(''); }} className="btn-primary !px-5">Apply</button>
          </div>
        </>
      )}
    </div>
  );
}

const PLACE = /^((?!veget|pescatar)\w+ian|\w+(nese|guese|talese)|african|american|arabic|british|cajun|creole|cuban|english|filipino|french|german|greek|indian|irish|korean|lebanese|mexican|moroccan|polish|scottish|somali|south|spanish|sri|swedish|swiss|thai|turkish|welsh|yoruba|igbo|hausa|bbq)\b/i;
/** "Chicken, rice and salad" / "Turkey sandwich with crisps". */
function dishName(names: string[]): string {
  // The notes in brackets ("scrambled eggs in tomato stew") belong to the list below, not the title. "Nigerian" keeps its capital.
  const short = names.map((x) => x.replace(/\s*\([^)]*\)/g, '').trim() || x);
  const n = short.map((x, i) => (i && !PLACE.test(x) ? x.charAt(0).toLowerCase() : x.charAt(0).toUpperCase()) + x.slice(1));
  if (n.length <= 1) return n[0] ?? 'Your meal';
  if (n.length === 2) return `${n[0]} with ${n[1]}`;
  return `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
}

/**
 * The first thing after a scan: the photo, the meal's name, servings and its four main numbers,
 * then Fix results (every food, weight and hidden extra) or Done (logs it all).
 * Numbers come from the matched database records × the AI's weight estimate.
 */
function QuickResult({ matches, photoUrl, quality, note, onClose, onRetake, onFix, onDone, onFollowUp, onPlan, onPlate, onSaveLater, onHistory, onRecipe, onAsk, status }: {
  onPlate: (rows: { food: Food; grams: number }[], extras: { food: Food; grams: number }[], name: string) => void;
  status?: ScanStatus;
  onPlan: (rows: { food: Food; grams: number }[], extras: { food: Food; grams: number }[]) => void;
  onSaveLater: (rows: { food: Food; grams: number }[], extras: { food: Food; grams: number }[], name: string) => void;
  onHistory: () => void; onRecipe: () => void; onAsk: (q: string) => void;
  matches: MatchedItem[]; photoUrl?: string; quality: 'good' | 'fair' | 'poor'; note: string;
  onClose: () => void; onRetake: () => void; onFix: (servings: number, extras: Extra[]) => void; onFollowUp: (said: string) => Promise<boolean>;
  onDone: (rows: { food: Food; grams: number }[], extras: { food: Food; grams: number; dish: string }[]) => void;
}) {
  const [servings, setServings] = useState(1);
  const [saved, setSaved] = useState(false);
  const [said, setSaid] = useState('');
  const [asking, setAsking] = useState(false);
  const ask = async () => { if (!said.trim() || asking) return; haptic(); setAsking(true); if (await onFollowUp(said.trim())) setSaid(''); setAsking(false); };
  const time = useMemo(() => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }), []);
  const rows = matches.map((m) => ({ name: m.item.name, food: m.candidates[0] as Food | undefined, grams: Math.round(m.item.estimatedGrams * servings) }));
  // Oil, butter, sauces: only counted when the person says they were used.
  const [picked, setPicked] = useState<Extra[]>([]);
  const seenIn = new Map<string, Extra>();
  for (const m of matches) for (const h of m.hidden) { const g = Math.round(h.extra.usual * servings); if (g > 0 && !seenIn.has(h.food.id)) seenIn.set(h.food.id, { ...asExtra(h.food, h.extra.name, 'g'), qty: g }); }
  const maybe = [...seenIn.values()].filter((x) => !picked.some((y) => y.id === x.id));
  const title = dishName(matches.map((m) => m.item.name));
  const extras = picked.filter((x) => extraGrams(x) > 0).map((x) => ({ food: x.food, grams: extraGrams(x), dish: title, name: x.name, amount: extraAmount(x) }));
  const usable = rows.filter((r): r is { name: string; food: Food; grams: number } => !!r.food && r.grams > 0);
  const missing = rows.length - usable.length;
  const t = [...usable, ...extras].reduce((a, r) => {
    const k = r.grams / 100;
    return { kcal: a.kcal + (r.food.per100.kcal ?? 0) * k, protein: a.protein + r.food.per100.protein * k, carbs: a.carbs + (r.food.per100.carbs ?? 0) * k, fat: a.fat + (r.food.per100.fat ?? 0) * k };
  }, { kcal: 0, protein: 0, carbs: 0, fat: 0 });
  // The person's own nutrients (Settings → Nutrients I track) for the whole plate; unknown when a food has no value.
  const priority = usePriorityNutrients();
  useDetails(priority.some(isDetail));
  const mineExtra = Object.fromEntries(ALL_KEYS.map((k) => {
    let sum = 0, gap = false;
    for (const r of [...usable, ...extras]) { const v = valueOf(r.food, k); if (v == null) gap = true; else sum += (v * r.grams) / 100; }
    return [k, gap && sum === 0 ? null : sum];
  }));
  const step = (d: number) => { haptic(); setServings((x) => Math.min(10, Math.max(0.5, Math.round((x + d) * 2) / 2))); };
  const tiles = [
    { label: 'Calories', value: energy(t.kcal), icon: Flame, tone: 'text-ink' },
    { label: 'Carbs', value: `${fmt(t.carbs)}g`, icon: Wheat, tone: 'text-[rgb(var(--carbs-ink))]' },
    { label: 'Protein', value: `${fmt(t.protein)}g`, icon: Drumstick, tone: 'text-accent' },
    { label: 'Fat', value: `${fmt(t.fat)}g`, icon: Droplet, tone: 'text-[rgb(var(--fat-ink))]' },
  ];
  /** Which food gives at least half of the meal's carbs, protein or fat, so people can see what's what. */
  const all = [...usable, ...extras];
  const main = (r: { food?: Food; grams: number }) => mainFor(r, all);
  const glass = 'grid h-11 w-11 place-items-center rounded-full bg-black/35 text-white backdrop-blur-md';
  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col" aria-label="Scan result">
      <div className="relative h-[34vh] min-h-[220px] w-full overflow-hidden bg-raised">
        {photoUrl && <img src={photoUrl} alt="Your meal" className="h-full w-full object-cover" />}
        <div className="pt-safe absolute inset-x-0 top-0 flex items-center justify-between px-4 pt-3">
          <button onClick={onClose} className={glass} aria-label="Close"><X size={20} strokeWidth={2.4} /></button>
          <p className="text-[17px] font-semibold text-white drop-shadow">Nutrition</p>
          <button onClick={onRetake} className={glass} aria-label="Retake"><RotateCcw size={18} /></button>
        </div>
      </div>
      <div className="relative -mt-7 flex flex-1 animate-fade-up flex-col rounded-t-[28px] bg-bg px-5 pb-44 pt-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-raised px-2.5 py-1 text-[13px] font-semibold text-silver">{time}</span>
          <span className={cx('rounded-full px-2.5 py-1 text-[13px] font-semibold', status ? 'bg-accent/15 text-accent' : 'bg-raised text-silver')} data-testid="scan-status">{status && <Check size={12} strokeWidth={3} className="mr-1 inline -translate-y-px" />}{scanStatusLabel(status)}</span>
          <button onClick={onHistory} className="ml-auto flex items-center gap-1 rounded-full bg-raised px-2.5 py-1 text-[13px] font-semibold text-silver" data-testid="scan-history-open"><HistoryIcon size={12} /> History</button>
          {quality !== 'good' && <span className="rounded-full border border-dashed border-silver/60 px-2.5 py-1 text-[13px] font-semibold text-silver">{quality === 'poor' ? 'Hard photo · rough estimate' : 'Estimate'}</span>}
        </div>
        <div className="mt-2 flex items-start justify-between gap-3">
          <h1 className="min-w-0 flex-1 text-[22px] font-extrabold leading-tight tracking-tight">{dishName(matches.map((m) => m.item.name))}</h1>
          <div className="flex shrink-0 items-center rounded-full border-2 border-line" role="group" aria-label="Servings">
            <button onClick={() => step(-0.5)} disabled={servings <= 0.5} className="grid h-10 w-10 place-items-center disabled:opacity-30" aria-label="Less"><Minus size={16} strokeWidth={2.6} /></button>
            <span className="num min-w-[2ch] text-center text-[17px] font-bold" aria-live="polite">{servings}</span>
            <button onClick={() => step(0.5)} className="grid h-10 w-10 place-items-center" aria-label="More"><Plus size={16} strokeWidth={2.6} /></button>
          </div>
        </div>
        <button onClick={() => onFix(servings, picked)} className="mt-4 grid w-full grid-cols-4 gap-1 text-left" data-testid="scan-totals" aria-label={`Change amounts. ${tiles.map((x) => `${x.label} ${x.value}`).join(', ')}`}>
          {tiles.map(({ label, value, icon: Icon, tone }) => (
            <span key={label} className="min-w-0">
              <span className="flex items-center gap-1 text-[13px] text-silver"><Icon size={14} strokeWidth={2.2} className={cx('shrink-0', tone)} />{label}</span>
              <span className="num mt-0.5 block whitespace-nowrap text-[18px] font-extrabold">{value}</span>
            </span>
          ))}
        </button>
        <div data-testid="scan-my-nutrients"><PriorityGlance priority={priority} values={mineExtra} /></div>
        <h2 className="mt-6 text-[17px] font-bold">What each food gives you</h2>
        <ul className="divide-y divide-line" data-testid="scan-breakdown">
          {rows.map((r, i) => (
            <li key={i} className="flex gap-3 py-3.5">
              {r.food && <FoodVisual name={r.food.name} size={40} className="!rounded-full" />}
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 text-[16px] font-semibold leading-snug">{r.name}</p>
                  {r.food && <p className="num shrink-0 text-[16px] font-bold">{energy(part(r, 'kcal'))}</p>}
                </div>
                <p className="text-[14px] text-silver">{r.food ? `About ${fmt(r.grams)} g · ${splitName(r.food.name).title}` : 'Needs a match. Tap Pick matches.'}</p>
                {r.food && <MacroSplit r={r} main={main(r)} />}
              </div>
            </li>
          ))}
          {extras.map((x, i) => (
            <li key={`x${i}`} className="py-3.5">
              <div className="flex items-start justify-between gap-3"><p className="min-w-0 text-[16px] font-semibold">{x.name}</p><p className="num shrink-0 text-[16px] font-bold">{energy(part(x, 'kcal'))}</p></div>
              <p className="text-[14px] text-silver">{x.amount}{/ g$/.test(x.amount) ? '' : ` · ${fmt(x.grams, x.grams < 10 ? 1 : 0)} g`} · added by you</p>
              <MacroSplit r={x} main={main(x)} />
            </li>
          ))}
        </ul>
        {maybe.length > 0 && (
          <div className="mt-3">
            <p className="text-[14px] font-semibold">Used any of these? <span className="font-normal text-silver">Photos can’t show them.</span></p>
            <div className="mt-2 flex flex-wrap gap-2">
              {maybe.map((x) => <button key={x.id} onClick={() => { haptic(); setPicked((c) => [...c, x]); }} className="chip !h-10 text-[14px]"><Plus size={14} /> {x.name} · ~{fmt(x.qty)} g</button>)}
            </div>
          </div>
        )}
        <div className="mt-3"><AddExtras value={picked} onChange={setPicked} foods={usable.map((r) => r.food)} /></div>
        {!missing && (
          <div className="mt-4 flex flex-wrap gap-2">
            <button onClick={() => onPlate(usable, extras, dishName(matches.map((m) => m.item.name)))} className="chip !h-10 text-[14px]" data-testid="scan-plate"><Layers size={15} /> Change what’s in it</button>
            <button onClick={onRecipe} className="chip !h-10 text-[14px]" data-testid="scan-recipe">Create recipe</button>
            <button onClick={() => onAsk(`About my scanned meal "${dishName(matches.map((m) => m.item.name))}": ${usable.map((r) => `${r.name} ~${r.grams} g`).join(', ')}. How does it fit my day, and what could I change?`)} className="chip !h-10 text-[14px]" data-testid="scan-ask">Ask Coach about it</button>
            <button onClick={() => { const txt = `${dishName(matches.map((m) => m.item.name))}: ${energy(t.kcal)} · ${fmt(t.protein)} g protein · ${fmt(t.carbs)} g carbs · ${fmt(t.fat)} g fat (estimate, Nutivili AI)`; if (navigator.share) void navigator.share({ text: txt }).catch(() => undefined); else void navigator.clipboard?.writeText(txt).then(() => toast('Nutrition copied')); }} className="chip !h-10 text-[14px]">Share nutrition</button>
          </div>
        )}
        <div className="mt-4">
          <p className="text-[15px] font-semibold">Anything to add or fix?</p>
          <div className="mt-2 flex gap-2">
            <input value={said} onChange={(e) => setSaid(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void ask()} maxLength={300} disabled={asking} placeholder="e.g. no oil · it was 2 eggs · I also had a Coke" className="field min-w-0 flex-1" aria-label="Add or fix something about this meal" />
            <button onClick={() => void ask()} disabled={!said.trim() || asking} className="btn-primary !h-14 shrink-0 !px-5" aria-label="Update meal">{asking ? <Loader2 size={18} className="animate-spin" /> : 'Update'}</button>
          </div>
        </div>
        {note && <p className="mt-3 text-[13px] leading-relaxed text-silver">{note}</p>}
        <p className="mt-3 text-[13px] leading-relaxed text-dim">AI names the food and guesses the weight; nutrition comes from the food database. Weights marked ~ are estimates — Fix results to weigh or change anything.</p>
      </div>
      <div className="pb-safe fixed inset-x-0 bottom-0 z-20 mx-auto max-w-lg border-t border-line bg-bg/95 px-5 pt-3 backdrop-blur" style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}>
        {missing ? (
          <button onClick={() => onFix(servings, picked)} className="btn-primary w-full">Pick matches</button>
        ) : (
          <>
            <div className="flex gap-2">
              <button onClick={() => onDone(usable, extras)} disabled={status?.kind === 'logged'} className="btn-primary flex-[1.6] whitespace-nowrap" data-testid="scan-add-diary">{status?.kind === 'logged' ? 'Added to Diary' : 'Add to Diary'}</button>
              <button onClick={() => { haptic(); toast('Not added — it’s kept in your scan history'); onClose(); }} className="btn-ghost flex-1 whitespace-nowrap !px-3 text-[15px]" data-testid="scan-just-viewing">Just viewing</button>
            </div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              <button onClick={() => { onSaveLater(usable, extras, dishName(matches.map((m) => m.item.name))); setSaved(true); }} disabled={saved || status?.kind === 'saved'} className="flex h-11 items-center justify-center gap-1.5 rounded-full bg-raised text-[13px] font-semibold disabled:text-accent" data-testid="scan-save-later"><Bookmark size={15} /> {saved || status?.kind === 'saved' ? 'Saved' : 'Save for later'}</button>
              <button onClick={() => onPlan(usable, extras)} disabled={status?.kind === 'planned'} className="flex h-11 items-center justify-center gap-1.5 rounded-full bg-raised text-[13px] font-semibold disabled:text-accent" data-testid="scan-plan"><CalendarPlus size={15} /> {status?.kind === 'planned' ? 'Planned' : 'Plan it'}</button>
              <button onClick={() => onFix(servings, picked)} className="flex h-11 items-center justify-center gap-1.5 rounded-full bg-raised text-[13px] font-semibold" data-testid="scan-edit"><Pencil size={15} /> Edit</button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Free plan: how many AI scans are left today (resets every day). Hidden for Plus. */
function ScansLeft() {
  const [left, setLeft] = useState<{ left: number; limit: number } | null>(null);
  useEffect(() => {
    void import('@/lib/premium').then((m) => m.fetchUsage()).then((u) => {
      const f = u?.features?.scan;
      if (u && !u.admin && f && f.limit != null && f.limit > 0) setLeft({ left: Math.max(0, f.limit - f.used), limit: f.limit });
    }).catch(() => undefined);
  }, []);
  if (!left) return null;
  return (
    <div className="mb-3 flex justify-center">
      <a href="/premium" className="rounded-full bg-black/45 px-4 py-2 text-[13px] font-semibold text-white backdrop-blur-md">
        {left.left > 0 ? `${left.left} of ${left.limit} free AI scans left today` : 'No AI scans left today · search or barcode still work · Plus for unlimited'}
      </a>
    </div>
  );
}

/** Scan history: earlier scans on this phone, ready to add again without another AI scan. */
function ScanHistorySheet({ open, onClose, onAdd, onPlan, onSave }: { open: boolean; onClose: () => void; onAdd: (r: ScanRecord) => void; onPlan: (r: ScanRecord) => void; onSave: (r: ScanRecord) => void }) {
  const [list, setList] = useState<ScanRecord[]>([]);
  useEffect(() => { if (open) setList(scanHistory()); }, [open]);
  return (
    <Sheet open={open} onClose={onClose} title="Scan history">
      <div className="" data-testid="scan-history">
        {list.length === 0 ? (
          <p className="mt-6 rounded-2xl bg-raised px-4 py-6 text-center text-[14px] text-silver">No scans yet. Meals you scan will appear here.</p>
        ) : (
          <ul className="mt-4 space-y-2.5">
            {list.map((r) => {
              const kcal = r.items.reduce((a, x) => a + ((x.food.per100.kcal ?? 0) * x.grams) / 100, 0);
              return (
                <li key={r.id} className="card p-3.5" data-testid="scan-history-row">
                  <div className="flex items-start gap-3">
                    <ScanThumb photoId={r.photoId} name={r.items[0]?.food.name ?? r.dish} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-semibold">{r.dish}</p>
                      <p className="text-[13px] text-silver">{relativeDay(todayKeyOf(r.at))} · {new Date(r.at).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })} · ~{energy(kcal)} · {r.items.length} food{r.items.length > 1 ? 's' : ''}</p>
                      <p className="num text-[14px]">{(['carbs', 'protein', 'fat'] as const).map((m) => `${m.charAt(0).toUpperCase()}${m.slice(1)} ${fmt(r.items.reduce((a, x) => a + part(x, m), 0))} g`).join(' · ')}</p>
                      <span className={cx('mt-1 inline-block rounded-full px-2 py-0.5 text-[12px] font-semibold', r.status ? 'bg-accent/15 text-accent' : 'bg-raised text-silver')} data-testid="history-status">{scanStatusLabel(r.status)}</span>
                    </div>
                    <button onClick={() => { removeScan(r.id); setList(scanHistory()); }} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-dim" aria-label={`Remove ${r.dish} from scan history`}><Trash2 size={15} /></button>
                  </div>
                  {r.items.length > 1 && (
                    <details className="mt-2">
                      <summary className="cursor-pointer py-1 text-[14px] font-semibold text-accent">What each food gives you</summary>
                      <ul className="divide-y divide-line">{r.items.map((x, i) => <li key={i} className="py-2"><span className="flex justify-between gap-3 text-[15px] font-semibold"><span>{splitName(x.food.name).title}</span><span className="num shrink-0">{energy(part(x, 'kcal'))}</span></span><MacroSplit r={x} main={mainFor(x, r.items)} /></li>)}</ul>
                    </details>
                  )}
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <button onClick={() => onAdd(r)} className="flex h-10 items-center justify-center rounded-full bg-primary text-[13px] font-semibold text-on-primary" data-testid="history-add">{r.status?.kind === 'logged' ? 'Add again' : 'Add to diary'}</button>
                    <button onClick={() => onPlan(r)} className="flex h-10 items-center justify-center rounded-full bg-raised text-[13px] font-semibold">Plan it</button>
                    <button onClick={() => { onSave(r); setList(scanHistory()); }} className="flex h-10 items-center justify-center rounded-full bg-raised text-[13px] font-semibold">Save meal</button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

const todayKeyOf = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function ScanThumb({ photoId, name }: { photoId?: string; name: string }) {
  const url = usePhotoUrl(photoId);
  return url ? <img src={url} alt="" className="h-12 w-12 shrink-0 rounded-2xl object-cover" /> : <FoodVisual name={name} size={48} className="!rounded-2xl" />;
}
