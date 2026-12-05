import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Pause, Play, RotateCcw, Thermometer, X } from 'lucide-react';
import { cx } from './ui';
import { haptic, toast } from './fx';

export interface CookModeStep { text: string; minutes?: number; heat?: string; oven_c?: number }

const HEAT_WORDS: Record<string, string> = { low: 'Low heat', 'medium-low': 'Medium-low heat', medium: 'Medium heat', 'medium-high': 'Medium-high heat', high: 'High heat' };
const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;

/** Keeps the screen on while cooking (where the browser allows it). */
function useWakeLock() {
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null;
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } };
    const get = () => { nav.wakeLock?.request('screen').then((l) => { lock = l; }, () => undefined); };
    get();
    const again = () => { if (document.visibilityState === 'visible') get(); };
    document.addEventListener('visibilitychange', again);
    return () => { document.removeEventListener('visibilitychange', again); void lock?.release().catch(() => undefined); };
  }, []);
}

/** A countdown for one step. Starts when tapped; buzzes and shows a message at zero. */
function StepTimer({ minutes, label }: { minutes: number; label: string }) {
  const total = Math.round(minutes * 60);
  const [left, setLeft] = useState(total);
  const [running, setRunning] = useState(false);
  const end = useRef(0);
  useEffect(() => { setLeft(total); setRunning(false); }, [total, label]);
  useEffect(() => {
    if (!running) return;
    end.current = Date.now() + left * 1000;
    const t = setInterval(() => {
      const s = Math.round((end.current - Date.now()) / 1000);
      if (s <= 0) {
        setLeft(0); setRunning(false); clearInterval(t);
        try { navigator.vibrate?.([300, 150, 300]); } catch { /* not supported */ }
        toast(`Time’s up: ${label}`);
      } else setLeft(s);
    }, 250);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);
  return (
    <div className="mt-3 flex items-center gap-3" data-testid="cook-timer">
      <span className={cx('num text-[34px] font-extrabold tabular-nums', left === 0 && 'text-accent')}>{mmss(left)}</span>
      <button onClick={() => { haptic(); if (left === 0) setLeft(total); setRunning((r) => !r); }} className="btn-primary !h-12 !w-12 !rounded-full !p-0" aria-label={running ? 'Pause timer' : 'Start timer'}>
        {running ? <Pause size={20} /> : <Play size={20} />}
      </button>
      <button onClick={() => { haptic(); setRunning(false); setLeft(total); }} className="btn-ghost !h-12 !w-12 !rounded-full !p-0" aria-label="Reset timer"><RotateCcw size={18} /></button>
    </div>
  );
}

/** Full-screen cooking: one long list. Ingredients (already scaled to the servings) to tick off, then every step
 * in order with its heat, oven and its own timer. Tap a step to mark it done. */
export function CookMode({ title, servings, ingredients, steps, onClose }: { title: string; servings: number; ingredients: string[]; steps: CookModeStep[]; onClose: () => void }) {
  useWakeLock();
  const [have, setHave] = useState<Set<number>>(new Set());
  const [done, setDone] = useState<Set<number>>(new Set());
  const flip = (set: (f: (s: Set<number>) => Set<number>) => void, i: number) => set((h) => { const n = new Set(h); if (n.has(i)) n.delete(i); else n.add(i); return n; });
  return createPortal(
    <div className="fixed inset-0 z-[60] flex flex-col bg-bg" role="dialog" aria-modal aria-label={`Cooking ${title}`} data-testid="cook-mode">
      <header className="flex items-center gap-3 border-b border-line px-5 pb-3 pt-[max(env(safe-area-inset-top),16px)]">
        <button onClick={onClose} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-raised" aria-label="Close cooking mode"><X size={18} /></button>
        <p className="min-w-0 flex-1 text-[16px] font-bold leading-snug">{title}</p>
        <span className="shrink-0 rounded-full bg-raised px-3 py-1 text-[13px] font-semibold">Serves {servings}</span>
      </header>
      <main className="flex-1 overflow-y-auto px-5 pb-[max(env(safe-area-inset-bottom),24px)] pt-4">
        <p className="text-[20px] font-extrabold">Ingredients</p>
        <ul className="mt-1 divide-y divide-line">
          {ingredients.map((t, i) => (
            <li key={i}>
              <button onClick={() => { haptic(); flip(setHave, i); }} className="flex w-full items-center gap-3 py-3 text-left text-[17px]" aria-pressed={have.has(i)}>
                <span className={cx('grid h-7 w-7 shrink-0 place-items-center rounded-full border-2', have.has(i) ? 'border-accent bg-accent text-on-primary' : 'border-line')}>{have.has(i) && <Check size={15} />}</span>
                <span className={cx(have.has(i) && 'text-silver line-through')}>{t}</span>
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-7 text-[20px] font-extrabold">Method</p>
        <ol className="mt-2 space-y-3">
          {steps.map((step, i) => (
            <li key={i} className={cx('card p-4 transition', done.has(i) && 'opacity-60')} data-testid="cook-step">
              <button onClick={() => { haptic(); flip(setDone, i); }} className="flex w-full gap-3 text-left" aria-pressed={done.has(i)}>
                <span className={cx('num grid h-8 w-8 shrink-0 place-items-center rounded-full text-[15px] font-bold', done.has(i) ? 'bg-accent text-on-primary' : 'bg-raised')}>{done.has(i) ? <Check size={16} /> : i + 1}</span>
                <span className="text-[18px] leading-relaxed">{step.text}</span>
              </button>
              {(step.heat || step.oven_c) && (
                <div className="mt-3 flex flex-wrap gap-2 pl-11">
                  {step.heat && HEAT_WORDS[step.heat] && <span className="rounded-full bg-raised px-3 py-1 text-[14px] font-semibold">🔥 {HEAT_WORDS[step.heat]}</span>}
                  {step.oven_c ? <span className="inline-flex items-center gap-1 rounded-full bg-raised px-3 py-1 text-[14px] font-semibold"><Thermometer size={14} /> Oven {step.oven_c}°C</span> : null}
                </div>
              )}
              {step.minutes ? <div className="pl-11"><StepTimer minutes={step.minutes} label={`step ${i + 1}`} /></div> : null}
            </li>
          ))}
        </ol>
        <button onClick={() => { haptic(); onClose(); }} className="btn-primary mt-6 w-full !h-14 text-[16px]"><Check size={18} /> Done cooking</button>
      </main>
    </div>,
    document.body,
  );
}
