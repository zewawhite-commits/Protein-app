import { energy } from '@/lib/show';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarClock, Check, ChefHat, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { answers, dueToConfirm } from '@/lib/mealPlan';
import { addDays, fromKey, todayKey } from '@/lib/dates';
import { splitName } from '@/lib/foods';
import { diaryBlocks } from '@/lib/plates';
import { MEAL_LABELS } from '@/lib/meals';
import type { LogEntry } from '@/lib/types';
import { Sheet, fmt } from './ui';
import { haptic, toast } from './fx';

/** "Did you make it?" for one planned meal: yes (how much eaten), cooked for later, or no (something else, skipped, move). */
export function PlanCheckSheet({ entry, onClose }: { entry: LogEntry | null; onClose: () => void }) {
  const nav = useNavigate();
  const update = useStore((s) => s.updateEntry);
  const today = todayKey();
  const [step, setStep] = useState<'ask' | 'yes' | 'no' | 'move'>('ask');
  const [part, setPart] = useState(1);
  const [grams, setGrams] = useState('');
  const close = () => { setStep('ask'); setPart(1); setGrams(''); onClose(); };
  if (!entry) return null;
  const name = splitName(entry.food.name).title;
  const plan = entry.planGrams ?? entry.grams;
  const eaten = grams ? Number(grams.replace(',', '.')) || 0 : Math.round(plan * part);
  const kcal = ((entry.food.per100.kcal ?? 0) * eaten) / 100;
  const protein = ((entry.food.per100.protein ?? 0) * eaten) / 100;
  const ate = () => { haptic(15); update(entry.id, answers.ate(entry, eaten, today)); toast(`${name}: ${fmt(eaten)} g added to your diary`); close(); };
  return (
    <Sheet open onClose={close} title={step === 'ask' ? 'Did you make it?' : step === 'yes' ? 'How much did you eat?' : step === 'no' ? 'What happened?' : 'Move to…'}>
      <p className="text-[15px] text-silver"><span className="font-semibold text-ink">{name}</span> · {MEAL_LABELS[entry.meal]} · {fromKey(entry.date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'short' })} · planned {fmt(plan)} g</p>
      {step === 'ask' && (
        <div className="mt-4 grid gap-2">
          <button onClick={() => setStep('yes')} className="btn-primary w-full"><Check size={18} /> Yes, I ate it</button>
          {!entry.cooked && <button onClick={() => { update(entry.id, answers.cooked()); toast('Marked as cooked. We’ll ask again when you eat it.'); close(); }} className="btn-ghost w-full"><ChefHat size={18} /> Cooked it, eating later</button>}
          <button onClick={() => setStep('no')} className="btn-ghost w-full"><X size={18} /> No</button>
        </div>
      )}
      {step === 'yes' && (
        <div className="mt-4">
          <div className="grid grid-cols-4 gap-2">
            {[[0.5, 'Half'], [0.75, '¾'], [1, 'All of it'], [1.5, '1½×']].map(([v, l]) => <button key={l} onClick={() => { setPart(v as number); setGrams(''); }} aria-pressed={!grams && part === v} className={`chip !h-10 justify-center text-[14px] ${!grams && part === v ? 'chip-on' : ''}`}>{l}</button>)}
          </div>
          <label className="mt-3 flex items-center gap-2 rounded-2xl bg-raised px-4 py-2"><span className="text-[14px] text-silver">Or exact grams</span><input inputMode="decimal" value={grams} onChange={(e) => setGrams(e.target.value)} placeholder={String(Math.round(plan * part))} className="num w-full bg-transparent text-right text-lg font-bold outline-none" aria-label="Grams eaten" /></label>
          <p className="num mt-3 text-[15px]">{fmt(eaten)} g · {energy(kcal)} · {fmt(protein)} g protein</p>
          <button onClick={ate} disabled={eaten <= 0} className="btn-primary mt-3 w-full">Add to Diary</button>
        </div>
      )}
      {step === 'no' && (
        <div className="mt-4 grid gap-2">
          <button onClick={() => { update(entry.id, answers.skipped()); close(); nav(`/add?date=${entry.date > today ? today : entry.date}&meal=${entry.meal}`); }} className="btn-primary w-full">I ate something else: log it</button>
          <button onClick={() => { update(entry.id, answers.skipped()); toast('Marked as skipped'); close(); }} className="btn-ghost w-full">I skipped this meal</button>
          <button onClick={() => setStep('move')} className="btn-ghost w-full"><CalendarClock size={18} /> Move it to another day</button>
        </div>
      )}
      {step === 'move' && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          {[0, 1, 2, 3, 4, 5, 6].map((i) => addDays(today, i)).filter((d) => d !== entry.date).map((d) => (
            <button key={d} onClick={() => { update(entry.id, answers.move(d)); toast(`Moved to ${fromKey(d).toLocaleDateString(undefined, { weekday: 'long' })}`); close(); }} className="btn-ghost w-full !text-[14px]">{d === today ? 'Today' : fromKey(d).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric' })}</button>
          ))}
        </div>
      )}
    </Sheet>
  );
}

/** On Home: planned meals whose time has passed (last 3 days), one card, asked once each. */
/**
 * Confirm several planned foods at once ("I ate everything as planned"), with Undo. Only food
 * on today or earlier; each keeps its planned amount so planned vs eaten stays visible.
 */
export function confirmAllPlanned(list: LogEntry[]) {
  const today = todayKey();
  const due = list.filter((e) => e.planned && !e.skipped && e.date <= today);
  if (!due.length) return 0;
  const { updateEntry } = useStore.getState();
  const before = due.map((e) => ({ id: e.id, patch: { planned: e.planned, skipped: e.skipped, planGrams: e.planGrams, grams: e.grams, date: e.date } }));
  for (const e of due) updateEntry(e.id, answers.ate(e, e.planGrams ?? e.grams, today) as never);
  haptic([10, 30, 10]);
  toast(`${due.length} planned item${due.length === 1 ? '' : 's'} added to your diary`, { action: { label: 'Undo', run: () => before.forEach((b) => updateEntry(b.id, b.patch as never)) } });
  return due.length;
}

/** Mark every still-planned food in a meal as skipped (never counted), with Undo. */
export function skipAllPlanned(list: LogEntry[]) {
  const due = list.filter((e) => e.planned && !e.skipped);
  if (!due.length) return 0;
  const { updateEntry } = useStore.getState();
  const before = due.map((e) => ({ id: e.id, patch: { skipped: e.skipped } }));
  for (const e of due) updateEntry(e.id, answers.skipped() as never);
  haptic();
  toast(`Marked ${due.length} planned item${due.length === 1 ? '' : 's'} as skipped`, { action: { label: 'Undo', run: () => before.forEach((b) => updateEntry(b.id, b.patch as never)) } });
  return due.length;
}

export function PlanDueCard() {
  const entries = useStore((s) => s.entries);
  const [open, setOpen] = useState<LogEntry | null>(null);
  const today = todayKey();
  // A plate is asked about once, as one meal.
  const due = diaryBlocks(dueToConfirm(entries, today, new Date().getHours()).filter((e) => e.date >= addDays(today, -3))).slice(0, 3);
  if (!due.length && !open) return null;
  return (
    <section className="card p-4" data-testid="plan-due">
      <p className="text-[15px] font-bold">From your meal plan</p>
      <ul className="mt-2 space-y-2">
        {due.map((b) => { const e = b.kind === 'food' ? b.entry : b.entries[0]; return b.kind === 'plate' ? (
          <li key={b.plate.id} className="flex items-center gap-2" data-testid="due-plate">
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{b.plate.name}</span><span className="block text-[13px] text-silver">{MEAL_LABELS[e.meal]}{e.date !== today ? ` · ${fromKey(e.date).toLocaleDateString(undefined, { weekday: 'long' })}` : ''}</span></span>
            <button onClick={() => skipAllPlanned(b.entries)} className="chip !h-9 shrink-0 !px-3 text-[14px]">Skipped</button>
            <button onClick={() => confirmAllPlanned(b.entries)} className="chip chip-on !h-9 shrink-0 !px-3 text-[14px]">Ate it</button>
          </li>
        ) : (
          <li key={e.id} className="flex items-center gap-2">
            <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{splitName(e.food.name).title}</span><span className="block text-[13px] text-silver">{MEAL_LABELS[e.meal]}{e.date !== today ? ` · ${fromKey(e.date).toLocaleDateString(undefined, { weekday: 'short' })}` : ''}{e.cooked ? ' · cooked' : ''}</span></span>
            <button onClick={() => setOpen(e)} className="chip chip-on !h-9 shrink-0 text-[14px]">Did you make it?</button>
          </li>
        ); })}
      </ul>
      {due.length > 1 && <button onClick={() => confirmAllPlanned(due.flatMap((b) => (b.kind === 'food' ? [b.entry] : b.entries)))} className="btn-ghost mt-3 w-full !h-10 text-[14px]" data-testid="plan-due-all"><Check size={16} /> Ate all as planned</button>}
      <PlanCheckSheet entry={open} onClose={() => setOpen(null)} />
    </section>
  );
}
