import { wantsNigerian } from '@/lib/tastes';
import { utter } from '@/lib/voice';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, ChevronDown, Layers, Mic, Minus, Pencil, Plus, Trash2, UtensilsCrossed, Volume2, VolumeX, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useAllFoods, useFoodDb } from '@/lib/hooks';
import { naturalServings } from '@/lib/describe';
import { searchFoods, splitName } from '@/lib/foods';
import { partsSaid, saidName, answer, amountText, bestHeard, joinHeard, listenLang, nextAsk, reread, setCount, shortName, showName, step, tidy, understand, useFood as withFood, type Ask, type Chip, type VoiceCtx, type VoiceLine } from '@/lib/voiceMeal';
import { heardShown, mealSaid } from '@/lib/spokenText';
import { todayKey } from '@/lib/dates';
import { MEAL_LABELS, rememberMeal, saidOwnMeal, useMealOptions } from '@/lib/meals';
import { AddMealChip } from './AddMeal';
import type { Meal } from '@/lib/types';
import { useNavigate } from 'react-router-dom';
import { handOver } from '@/lib/plateDraft';
import { withoutNote } from '@/lib/without';
import { FoodVisual } from './FoodIcon';
import { cx, fmt } from './ui';
import { haptic, tappedTwice, toast } from './fx';

export type Recognizer = { lang: string; interimResults: boolean; continuous: boolean; maxAlternatives?: number; start: () => void; stop: () => void; abort?: () => void; onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal?: boolean }> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error?: string }) => void) | null };
export const SR = typeof window !== 'undefined' ? ((window as unknown as Record<string, unknown>).SpeechRecognition ?? (window as unknown as Record<string, unknown>).webkitSpeechRecognition) as (new () => Recognizer) | undefined : undefined;
export const canUseVoice = !!SR;

/** How long a pause means "I've finished": long enough to think of the next food. */
const PAUSE = { meal: 2400, answer: 1600 };
const BARS = [4, 8, 14, 22, 14, 7, 5, 9, 20, 34, 46, 34, 20, 9, 5, 7, 14, 22, 14, 8, 4];
const totals = (lines: VoiceLine[]) => lines.flatMap((l) => partsSaid(l) ?? (l.food && l.grams ? [{ food: l.food, grams: l.grams }] : [])).reduce((a, x) => ({ kcal: a.kcal + ((x.food.per100.kcal ?? 0) * x.grams) / 100, protein: a.protein + (x.food.per100.protein * x.grams) / 100 }), { kcal: 0, protein: 0 });

/**
 * Log food with voice, on the phone (free: the phone's own speech recognition).
 * Say the meal → each food is found in Nutivili's database → anything not said is asked, one short
 * question at a time, answered by voice, a tap or typing → check it → Log meal. Typing is only there
 * to fix or fill in what voice didn't catch.
 */
export function VoiceSheet({ onClose, onSearch, date, meal: preMeal, plan }: { onClose: () => void; onSearch: (text: string) => void; date?: string; meal?: Meal; /** Opened from the planner: added as a plan, not as eaten. */ plan?: boolean }) {
  const { db } = useFoodDb();
  const all = useAllFoods();
  const custom = useStore((s) => s.customFoods);
  const picks = useStore((s) => s.picks);
  const entries = useStore((s) => s.entries);
  const country = useStore((s) => s.profile?.country);
  const addEntry = useStore((s) => s.addEntry);
  const nav = useNavigate();
  const westAfrican = useStore((st) => wantsNigerian(st.profile?.cuisines));
  const ctx = useMemo<VoiceCtx>(() => ({ custom, picks, entries, cache: new Map(), westAfrican }), [custom, picks, entries, db, all, westAfrican]); // eslint-disable-line react-hooks/exhaustive-deps

  const [heard, setHeard] = useState('');
  const [live, setLive] = useState('');
  const [listening, setListening] = useState(false);
  const [err, setErr] = useState('');
  const [lines, setLines] = useState<VoiceLine[]>([]);
  /** Said instead of the question when an answer couldn't be used. */
  const [again, setAgain] = useState<string | null>(null);
  const [typing, setTyping] = useState(!SR);
  const [editing, setEditing] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [meal, setMeal] = useState<Meal | undefined>(preMeal);
  const meals = useMealOptions(meal);
  const [speak, setSpeak] = useState(() => { try { return localStorage.getItem('nutivili-voice-replies') === 'on'; } catch { return false; } });
  const talkBack = (v: boolean) => { setSpeak(v); if (!v) window.speechSynthesis?.cancel(); try { localStorage.setItem('nutivili-voice-replies', v ? 'on' : 'off'); } catch { /* ignore */ } toast(v ? 'Questions are read out loud' : 'Questions are written only'); };

  const ask = useMemo(() => (lines.length ? nextAsk(lines, ctx) : null), [lines, ctx]);
  // What the microphone hears belongs to the newest state, not to the moment it was switched on.
  const now = useRef({ lines, ask, heard, ctx, speak, db });
  now.current = { lines, ask, heard, ctx, speak, db };

  const rec = useRef<Recognizer | null>(null);
  const quiet = useRef<ReturnType<typeof setTimeout>>();
  const closed = useRef(false);

  // The microphone and the voice always stop when the sheet closes or the person leaves the app.
  const stopAll = () => {
    clearTimeout(quiet.current);
    const r = rec.current;
    rec.current = null;
    if (r) { r.onend = null; r.onresult = null; r.onerror = null; try { r.abort ? r.abort() : r.stop(); } catch { /* already stopped */ } }
    try { window.speechSynthesis?.cancel(); } catch { /* none */ }
    setListening(false);
    setLive('');
  };
  useEffect(() => {
    closed.current = false;
    const hide = () => { if (document.visibilityState === 'hidden') stopAll(); };
    document.addEventListener('visibilitychange', hide);
    window.addEventListener('pagehide', stopAll);
    return () => { closed.current = true; stopAll(); document.removeEventListener('visibilitychange', hide); window.removeEventListener('pagehide', stopAll); };
  }, []);
  const close = () => { closed.current = true; stopAll(); onClose(); };

  function say(text: string, then?: () => void) {
    if (!now.current.speak || !('speechSynthesis' in window)) { then?.(); return; }
    try {
      window.speechSynthesis.cancel();
      const u = utter(text);
      u.onend = () => { if (!closed.current) then?.(); };
      window.speechSynthesis.speak(u);
    } catch { then?.(); }
  }

  /** Listen until they pause. `auto`: opened by the app after a question, not by a tap (some phones refuse that). */
  function listen(auto = false) {
    if (!SR || closed.current) return;
    stopAll();
    setErr('');
    const answering = !!now.current.ask;
    const r = new SR();
    r.lang = listenLang(navigator.language, country);
    r.interimResults = true;
    r.continuous = true;
    r.maxAlternatives = 4;
    let ways: string[] = [];
    const finish = () => {
      clearTimeout(quiet.current);
      if (rec.current !== r) return;
      rec.current = null;
      setListening(false);
      setLive('');
      if (closed.current || !ways[0]) return;
      take(answering && now.current.ask?.kind !== 'soup' && now.current.ask?.kind !== 'swallow' ? ways[0] : now.current.db ? bestHeard(ways, now.current.ctx) : ways[0]);
    };
    r.onresult = (e) => {
      const parts = Array.from(e.results);
      ways = [0, 1, 2, 3].map((k) => joinHeard(parts.map((p) => (p[k] ?? p[0]).transcript)));
      setLive(ways[0]);
      clearTimeout(quiet.current);
      quiet.current = setTimeout(() => { try { r.stop(); } catch { /* already stopped */ } setTimeout(finish, 600); }, answering ? PAUSE.answer : PAUSE.meal);
    };
    r.onend = finish;
    r.onerror = (e) => {
      const off = e?.error === 'not-allowed' || e?.error === 'service-not-allowed';
      if (e?.error === 'aborted') return;
      if (e?.error === 'no-speech') { if (!auto) setErr('I didn’t hear anything. Tap the mic and try again.'); return; }
      if (off && auto) return; // the mic just needs a tap: its label already says so
      if (off) { setErr('The microphone is off for Nutivili. Turn it on in your browser or phone settings, or type it here for now.'); setTyping(true); return; }
      setErr(e?.error === 'network' ? 'Voice needs the internet and it dropped out. Try again, or type it.' : 'I couldn’t hear that. Tap the mic and try again.');
    };
    rec.current = r;
    setListening(true);
    if (!auto) haptic();
    try { r.start(); } catch { rec.current = null; setListening(false); }
  }

  /** Something was said or typed: the answer to the question on screen, or (more of) the meal. */
  function take(said: string) {
    // "… for pre-workout": one of their own meals, named after "for".
    const own = saidOwnMeal(said, meals);
    const text = own?.rest || said;
    if (own) { setMeal(own.meal); if (!own.rest) return; }
    const { ask: q, lines: cur, ctx: c, heard: before } = now.current;
    if (!now.current.db) { setErr('Still loading the food list. Try again in a second.'); return; }
    if (q) { reply(q, text); return; }
    if (cur.length && /^(ok(ay)?|yes)?[\s,]*(log|save|add) (it|that|this|my meal|the meal|meal)[.!]?$/i.test(text.trim())) { logMeal(); return; }
    const m = mealSaid(text);
    if (m && meals.some((x) => x.value === m)) setMeal(m);
    const next = understand(text, c, cur);
    if (next.length === cur.length) { setErr(`I heard “${text}” but couldn’t pick out a food. Say it again, or tap the words to correct them.`); if (!before) setHeard(heardShown(text)); return; }
    setErr('');
    setAgain(null);
    setHeard(before ? `${before.replace(/[.\s]+$/, '')}. ${heardShown(text)}` : heardShown(text));
    setLines(next);
    setTyping(false);
    follow(next);
  }
  function reply(q: Ask, given: string | Chip) {
    stopAll();
    const r = answer(now.current.lines, q, given, now.current.ctx);
    setLines(r.lines);
    setErr('');
    setAgain(r.again ?? null);
    follow(r.lines, r.again);
  }
  /** Read the next question out (if they want that) and listen for the answer. */
  function follow(all: VoiceLine[], sayAgain?: string) {
    const q = all.length ? nextAsk(all, now.current.ctx) : null;
    now.current = { ...now.current, lines: all, ask: q };
    if (q) say(sayAgain ?? q.spoken ?? q.text, () => listen(true));
    else if (all.length) say(`I have ${all.map((l) => `${amountText(l).split(' · ')[0]} ${shortName(l.food!).toLowerCase()}`).join(', ')}. Tap log meal if that's right.`);
  }

  // Start listening once the food list is ready (so the first words aren't lost).
  const started = useRef(false);
  useEffect(() => { if (SR && db && !started.current) { started.current = true; listen(); } }, [db]); // eslint-disable-line react-hooks/exhaustive-deps

  const change = (key: string, to: (l: VoiceLine) => VoiceLine | null) => { stopAll(); setAgain(null); setLines((cur) => cur.flatMap((l) => (l.key === key ? to(l) ?? [] : l))); };
  const ready = lines.length > 0 && !ask && lines.every((l) => l.food && !l.unsure && l.grams && l.grams > 0);
  const sum = totals(lines);

  /** Everything found, on the plate screen: open a dish, add, swap or take out anything there. */
  function toPlate() {
    const all = now.current.lines;
    const link = handOver(all.flatMap((l) => partsSaid(l)?.map((p) => ({ food: p.food, grams: p.grams, name: p.name })) ?? [{ food: l.food!, grams: l.grams!, name: showName(l.food!, l.said.text) }]), { date: date ?? todayKey(), meal: meal ?? undefined, plan });
    haptic();
    close();
    nav(link);
  }
  function logMeal() {
    if (!meal) { toast('Choose which meal first'); return; }
    if (tappedTwice('voice')) return;
    const all = now.current.lines;
    const base = { date: date ?? todayKey(), meal, note: 'Logged by voice', ...(plan ? { planned: true } : {}) };
    // "Pasta without cheese" goes in as that dish's other ingredients, together as one plate.
    const ids = all.flatMap((l) => {
      const parts = partsSaid(l);
      if (!parts) return [addEntry({ ...base, food: l.food!, grams: l.grams! }).id];
      const plate = { id: crypto.randomUUID(), name: saidName(l), dish: l.food!.id };
      return parts.map((p) => addEntry({ ...base, food: { ...p.food, name: p.name }, grams: p.grams, plate: { ...plate, unit: p.unit } }).id);
    });
    rememberMeal(meal);
    haptic();
    toast(`${plan ? 'Planned' : 'Logged'} ${all.length} food${all.length > 1 ? 's' : ''} · ${fmt(totals(all).kcal)} kcal`, { action: { label: 'Undo', run: () => ids.forEach((id) => useStore.getState().removeEntry(id)) } });
    close();
  }

  const status = !SR ? 'Voice isn’t available in this browser' : listening ? 'Listening…' : !db ? 'Getting ready…' : ask ? 'Tap to answer' : lines.length ? 'Tap to add more' : 'Tap to speak';
  const shown = live && !ask ? live : heard;

  // Attached to the page itself, so nothing on the screen behind can push it out of view.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end bg-black/45 backdrop-blur-[2px]" onClick={close} role="dialog" aria-modal="true" aria-label="Log food with voice">
      <div className="mx-auto flex max-h-[94dvh] min-h-[82dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-[32px] bg-bg" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto mt-3 h-1.5 w-14 shrink-0 rounded-full bg-line" aria-hidden />
        <div className="grid shrink-0 grid-cols-[44px_1fr_44px] items-center gap-2 px-5 pt-3">
          <button onClick={close} className="grid h-11 w-11 place-items-center rounded-full bg-surface" style={{ boxShadow: 'var(--shadow)' }} aria-label="Close"><X size={19} /></button>
          <h2 className="text-center text-[17px] font-extrabold leading-tight min-[360px]:text-[17px]">Log food with voice</h2>
          <button onClick={() => talkBack(!speak)} aria-pressed={speak} className={cx('grid h-11 w-11 place-items-center rounded-full bg-surface', speak ? 'text-accent' : 'text-silver')} style={{ boxShadow: 'var(--shadow)' }} aria-label="Read questions out loud">{speak ? <Volume2 size={19} /> : <VolumeX size={19} />}</button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4">
          <Microphone on={listening} small={lines.length > 0} disabled={!SR || !db} status={status} onTap={() => { if (!listening) { listen(); return; } try { rec.current?.stop(); } catch { stopAll(); } }} />
          {!lines.length && <p className="mt-1 text-center text-[15px] leading-snug text-silver">Say what you ate, for example:<br />“two boiled eggs and toast”.</p>}
          {!lines.length && SR && <div className="mt-4 flex h-12 items-center justify-center gap-[5px]" aria-hidden>{BARS.map((h, i) => <span key={i} className={cx('w-[3px] rounded-full bg-primary', listening && 'sound-on')} style={{ height: h, opacity: h > 30 ? 1 : 0.45, animationDelay: `${(i % 7) * 90}ms` }} />)}</div>}

          {shown && (editing
            ? <EditHeard text={heard} onCancel={() => setEditing(false)} onSave={(t) => { setEditing(false); setHeard(heardShown(t)); setAgain(null); setErr(''); const next = db ? reread(t, ctx, lines) : lines; setLines(next); if (next.length) follow(next); else setErr('I couldn’t pick out a food in that. Try naming the foods, like “two eggs and toast”.'); }} />
            : (
              <button onClick={() => { stopAll(); setEditing(true); }} className="mt-4 flex w-full items-center gap-3 rounded-3xl bg-surface px-3.5 py-3 text-left" style={{ boxShadow: 'var(--shadow)' }} aria-label={`You said: ${shown}. Tap to correct it`} data-testid="voice-heard">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-accent"><Mic size={17} /></span>
                <span className="min-w-0 flex-1 text-[15px] leading-snug">{shown}</span>
                {live && !ask ? null : lines.length ? <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-on-primary"><Check size={15} strokeWidth={3} /></span> : <Pencil size={16} className="shrink-0 text-silver" />}
              </button>
            ))}
          {err && <p className="mt-3 text-center text-[14px] font-semibold text-danger" role="alert">{err}</p>}

          {ask && <Question key={`${ask.key}-${ask.kind}`} ask={ask} again={again} live={live} onAnswer={(a) => reply(ask, a)} onTyping={stopAll} />}

          {(typing || !SR) && !ask && <TypeBox label="Type what you ate" placeholder="e.g. 2 boiled eggs and toast" onSend={take} />}
          {!typing && SR && !listening && !ask && !lines.length && <button onClick={() => { stopAll(); setTyping(true); }} className="mx-auto mt-3 block h-11 px-4 text-[14px] font-semibold text-silver">Can’t talk right now? Type instead</button>}

          <div className="mt-4 rounded-3xl bg-surface p-3.5" style={{ boxShadow: ready && !meal ? '0 0 0 2px rgb(var(--accent) / .6)' : 'var(--shadow)' }}>
            <div className="flex items-start gap-2">
              <span className="hidden h-9 w-9 shrink-0 place-items-center rounded-full bg-primary/10 text-accent min-[380px]:grid"><UtensilsCrossed size={17} /></span>
              <span className="shrink-0 pt-[8px] text-[14px] font-semibold">Meal for</span>
              <div className="flex min-w-0 flex-1 flex-wrap gap-1.5" role="group" aria-label="Meal for">
                {meals.map((m) => <button key={m.value} onClick={() => { haptic(); setMeal(m.value); }} aria-pressed={meal === m.value} className={cx('h-9 rounded-full px-2.5 text-[13px] font-semibold', meal === m.value ? 'bg-primary text-on-primary' : 'bg-raised')}>{m.label}</button>)}
                <AddMealChip onAdded={setMeal} className="h-9 rounded-full px-2.5 text-[13px] font-semibold" />
              </div>
            </div>
          </div>

          {lines.length > 0 && (
            <div className="mt-4 rounded-3xl bg-surface px-3.5 pb-1.5 pt-4" style={{ boxShadow: 'var(--shadow)' }} data-testid="voice-found">
              <p className="text-[17px] font-bold">We found this for you</p>
              <div className="divide-y divide-line">
                {lines.map((l) => <FoodRow key={l.key} line={l} open={open === l.key} onOpen={() => setOpen((o) => (o === l.key ? null : l.key))} onChange={(to) => change(l.key, to)} custom={custom} />)}
              </div>
            </div>
          )}
          {ready && <button onClick={toPlate} className="mt-3 flex min-h-12 w-full items-center gap-3 rounded-2xl bg-accent/10 px-4 py-3 text-left text-[14px]" data-testid="voice-plate"><Layers size={18} className="shrink-0 text-accent" /><span><b>Change what’s in it</b> Add, swap or take out any ingredient.</span></button>}
          {!lines.length && heard && !listening && <button onClick={() => { onSearch(heard); close(); }} className="mx-auto mt-3 block h-11 px-4 text-[14px] font-semibold text-accent">Look it up in food search</button>}
        </div>

        <div className="shrink-0 px-5 pb-[max(env(safe-area-inset-bottom),1.25rem)] pt-2">
          {lines.length > 0 && <p className="num mb-2 text-center text-[14px] text-silver" aria-live="polite">{ask ? 'Answer the question above to finish' : !meal ? 'Choose a meal above' : `${plan ? 'Plan for' : 'Total for'} ${meals.find((m) => m.value === meal)?.label ?? MEAL_LABELS[meal]}: ${fmt(sum.kcal)} kcal · ${fmt(sum.protein, 1)} g protein`}</p>}
          <button disabled={!ready} onClick={logMeal} className="btn-primary w-full"><Check size={19} /> {plan ? 'Add to plan' : 'Log meal'}</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Microphone({ on, small, disabled, status, onTap }: { on: boolean; small: boolean; disabled: boolean; status: string; onTap: () => void }) {
  const ring = small ? 'h-[104px] w-[104px]' : 'h-[184px] w-[184px]', mid = small ? 'h-[84px] w-[84px]' : 'h-[132px] w-[132px]', core = small ? 'h-16 w-16' : 'h-[88px] w-[88px]';
  return (
    <div className="mt-3 grid place-items-center">
      <button disabled={disabled} onClick={onTap} className={cx('relative grid place-items-center rounded-full bg-primary/[0.07] transition-all active:scale-95 disabled:opacity-50', ring)} aria-label={on ? 'Stop listening' : status === 'Tap to answer' ? 'Answer with your voice' : 'Start listening'}>
        {on && <span className="absolute inset-3 animate-ping rounded-full bg-primary/10 motion-reduce:animate-none" />}
        <span className={cx('grid place-items-center rounded-full bg-primary/[0.12]', mid)}><span className={cx('grid place-items-center rounded-full bg-primary text-on-primary', core)}><Mic size={small ? 27 : 38} /></span></span>
      </button>
      <p className="mt-1.5 text-[17px] font-bold" aria-live="polite">{status}</p>
    </div>
  );
}

/** The one thing still missing, answered by voice, a tap, or typing just that part. */
function Question({ ask, again, live, onAnswer, onTyping }: { ask: Ask; again: string | null; live: string; onAnswer: (a: string | Chip) => void; onTyping: () => void }) {
  const [picked, setPicked] = useState<Record<number, string>>({});
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = box.current; el?.scrollIntoView?.({ block: el.offsetHeight > (el.parentElement?.clientHeight ?? 0) * 0.8 ? 'start' : 'nearest', behavior: 'smooth' }); }, []);
  const groups = ask.groups ?? [];
  const pick = (i: number, label: string) => {
    haptic();
    const next = { ...picked, [i]: label };
    setPicked(next);
    if (groups.every((_, k) => next[k])) onAnswer(groups.map((_, k) => next[k].toLowerCase()).join(' '));
  };
  const others = ask.chips.map((c) => <button key={c.label} onClick={() => { haptic(); onAnswer(c); }} className={cx('min-h-[40px] rounded-full px-3.5 py-2 text-left text-[14px] font-semibold leading-tight', c.drop ? 'text-silver underline underline-offset-2' : 'bg-surface')}>{c.label}</button>);
  const chip = 'min-h-[40px] rounded-full px-3.5 py-2 text-left text-[14px] font-semibold leading-tight';
  return (
    <div ref={box} className="mt-4 scroll-mt-3 rounded-3xl bg-primary/[0.08] p-4" role="group" aria-label="Question" data-testid="voice-question">
      <p className="text-[17px] font-bold leading-snug" aria-live="assertive">{ask.text}</p>
      {again && again !== ask.text && <p className="mt-1 text-[14px] text-silver" role="status">{again}</p>}
      {live && <p className="mt-1 text-[14px] text-silver">“{live}”</p>}
      {groups.map((g, i) => <div key={i} className="mt-3 flex flex-wrap gap-2">{g.map((label) => <button key={label} onClick={() => pick(i, label)} aria-pressed={picked[i] === label} className={cx(chip, picked[i] === label ? 'bg-primary text-on-primary' : 'bg-surface')}>{label}</button>)}{i === groups.length - 1 && others}</div>)}
      {!groups.length && <div className="mt-3 flex flex-wrap gap-2">{others}</div>}
      <TypeBox label="Type your answer" placeholder={ask.hint} onSend={onAnswer} onFocus={onTyping} />
    </div>
  );
}

function TypeBox({ label, placeholder, onSend, onFocus }: { label: string; placeholder: string; onSend: (t: string) => void; onFocus?: () => void }) {
  const [t, setT] = useState('');
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (t.trim()) { onSend(t.trim()); setT(''); } }} className="mt-3 flex gap-2">
      <input className="field !h-11 min-w-0 flex-1 !text-[17px]" placeholder={placeholder} value={t} onFocus={onFocus} onChange={(e) => setT(e.target.value)} aria-label={label} enterKeyHint="done" />
      <button type="submit" disabled={!t.trim()} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-on-primary disabled:opacity-40" aria-label="Done"><Check size={18} strokeWidth={2.6} /></button>
    </form>
  );
}

function EditHeard({ text, onSave, onCancel }: { text: string; onSave: (t: string) => void; onCancel: () => void }) {
  const [t, setT] = useState(text);
  return (
    <form onSubmit={(e) => { e.preventDefault(); if (t.trim()) onSave(t.trim()); }} className="mt-4 rounded-3xl bg-surface p-3.5" style={{ boxShadow: 'var(--shadow)' }}>
      <textarea autoFocus rows={3} className="field !h-auto w-full !py-2.5 !text-[17px] leading-snug" value={t} onChange={(e) => setT(e.target.value)} aria-label="Correct what you said" />
      <div className="mt-2 grid grid-cols-2 gap-2">
        <button type="button" onClick={onCancel} className="btn-ghost !h-11 text-[14px]">Cancel</button>
        <button type="submit" disabled={!t.trim()} className="btn-primary !h-11 text-[14px]">Update</button>
      </div>
    </form>
  );
}

/** One food: what it is, how much, and − / +. Tap it to change the food, the serving or the grams. */
function FoodRow({ line: l, open, onOpen, onChange, custom }: { line: VoiceLine; open: boolean; onOpen: () => void; onChange: (to: (l: VoiceLine) => VoiceLine | null) => void; custom: ReturnType<typeof useStore.getState>['customFoods'] }) {
  const name = l.food && !l.unsure ? showName(l.food, l.said.text) : l.said.text.charAt(0).toUpperCase() + l.said.text.slice(1);
  const { kcal, protein } = totals([l]);
  return (
    <div className="py-3">
      <div className="flex items-center gap-3">
        <button onClick={onOpen} aria-expanded={open} aria-label={`Change ${name}`} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <FoodVisual name={l.food && !l.unsure ? l.food.name : ''} category={l.unsure ? undefined : l.food?.category} dish={l.food?.source === 'recipe'} size={54} />
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-[15px] font-bold leading-tight">{name}<ChevronDown size={14} className={cx('ml-1 inline text-silver transition', open && 'rotate-180')} /></span>
            {l.grams && !l.unsure ? <>
              <span className="num block text-[13px] leading-snug text-silver">{amountText(l)}</span>
              <span className="num block text-[13px] font-semibold leading-snug text-accent">{fmt(kcal)} kcal · {fmt(protein, 1)} g protein</span>
            </> : <span className="block text-[13px] font-semibold text-warn">{!l.food ? 'Not found yet' : l.unsure ? 'Check which one' : 'How much?'}</span>}
            {l.includes && <span className="block text-[13px] text-silver">{l.includes.join(', ')} already counted in it</span>}
            {l.said.without && l.food && l.grams && !l.unsure && <span className="block text-[13px] text-silver">{withoutNote(l.food, l.grams, l.said.without)}</span>}
            {l.said.partOf && <span className="block text-[13px] text-silver">In your {l.said.partOf}</span>}
          </span>
        </button>
        {l.grams && l.serving && !l.unsure ? (
          <div className="flex h-10 shrink-0 items-center rounded-full bg-raised">
            <button onClick={() => { haptic(); onChange((x) => step(x, false)); }} className="grid h-10 w-9 place-items-center" aria-label={`Less ${name}`}><Minus size={15} /></button>
            <span className="num min-w-[22px] text-center text-[14px] font-bold">{fmt(l.count ?? 0, 2).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '')}</span>
            <button onClick={() => { haptic(); onChange((x) => step(x, true)); }} className="grid h-10 w-9 place-items-center" aria-label={`More ${name}`}><Plus size={15} /></button>
          </div>
        ) : null}
      </div>
      {open && <Fix line={l} onChange={onChange} custom={custom} />}
    </div>
  );
}

function Fix({ line: l, onChange, custom }: { line: VoiceLine; onChange: (to: (l: VoiceLine) => VoiceLine | null) => void; custom: ReturnType<typeof useStore.getState>['customFoods'] }) {
  const [q, setQ] = useState('');
  const servings = l.food ? naturalServings(l.food).slice(0, 5) : [];
  const others = q.trim().length > 1 ? searchFoods(q, { custom, limit: 6 }) : l.options.filter((o) => o.id !== l.food?.id).slice(0, 3);
  const chip = 'min-h-[36px] rounded-full px-3 py-1.5 text-[13px] font-semibold';
  return (
    <div className="mt-3 rounded-2xl bg-raised/60 p-3">
      {l.food && !l.unsure && <>
        <p className="text-[13px] font-semibold text-silver">Serving</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
          {servings.map((s) => <button key={s.name} onClick={() => { haptic(); onChange((x) => setCount({ ...x, serving: null }, x.serving && x.serving.name !== 'g' && x.count ? x.count : 1, { name: tidy(s.name), per: s.per })); }} aria-pressed={l.serving?.name === tidy(s.name)} className={cx(chip, l.serving?.name === tidy(s.name) ? 'bg-primary text-on-primary' : 'bg-surface')}>{tidy(s.name)}</button>)}
          <label className="flex h-9 items-center gap-1 rounded-full bg-surface px-3 text-[13px] font-semibold"><input inputMode="decimal" className="num w-12 bg-transparent text-right !text-[17px] outline-none" value={l.grams ?? ''} onChange={(e) => { const v = Number(e.target.value.replace(',', '.')); onChange((x) => (e.target.value === '' || !(v > 0) ? { ...x, grams: null, count: null, serving: null } : setCount({ ...x, serving: null }, v, { name: 'g', per: 1 }))); }} aria-label={`Grams of ${l.said.text}`} /> g</label>
        </div>
      </>}
      <p className="mt-3 text-[13px] font-semibold text-silver">Not right? Choose another food</p>
      <input className="field mt-1.5 !h-11 !text-[17px]" placeholder="Search foods" value={q} onChange={(e) => setQ(e.target.value)} aria-label={`Search for the right food instead of ${l.said.text}`} />
      <div className="mt-1.5 space-y-1.5">
        {others.map((f) => <button key={f.id} onClick={() => { haptic(); setQ(''); onChange((x) => withFood(x, f)); }} className="block min-h-[40px] w-full rounded-xl bg-surface px-3 py-2 text-left text-[14px] font-semibold leading-tight">{splitName(f.name).title}<span className="block text-[13px] font-normal text-silver">{splitName(f.name).detail}</span></button>)}
        {q.trim().length > 1 && !others.length && <p className="px-1 text-[13px] text-silver">No food with that name.</p>}
      </div>
      <button onClick={() => { haptic(); onChange(() => null); }} className="mt-2 inline-flex h-10 items-center gap-1.5 text-[14px] font-semibold text-danger"><Trash2 size={15} /> Remove</button>
    </div>
  );
}
