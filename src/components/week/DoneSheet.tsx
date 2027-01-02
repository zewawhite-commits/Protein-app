import { typedNumber } from '@/lib/typed';
import { distIn, distOut, loadIn, loadOut, useUnits } from '@/lib/useUnits';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '@/store/useStore';
import { HAS_DISTANCE, activityName } from '@/lib/exercise';
import { activityOf, alreadyLogged, kindOf } from '@/lib/weekPlan';
import type { ScheduledWorkout } from '@/lib/schedule';
import { complete, matchTo, reopen } from '@/lib/weekActions';
import { Segmented, Sheet } from '../ui';
import { haptic, tappedTwice, toast } from '../fx';
import { ExerciseRows, fromRow, toRow } from './PlanSheet';

const undo = (id: string) => ({ action: { label: 'Undo', run: () => reopen(id) } });

/** What really happened: the numbers here go in the Diary, not the planned ones. */
export function DoneSheet({ item, onClose }: { item: ScheduledWorkout | null; onClose: () => void }) {
  const nav = useNavigate();
  const { lb, w: wu, d: du } = useUnits();
  const exercises = useStore((s) => s.exercises);
  const plans = useStore((s) => s.scheduledWorkouts);
  const [minutes, setMinutes] = useState('');
  const [km, setKm] = useState('');
  const [kg, setKg] = useState('');
  const [note, setNote] = useState('');
  const [rows, setRows] = useState<ReturnType<typeof toRow>[]>([]);
  const [how, setHow] = useState<'done' | 'partial'>('done');
  const [chosen, setChosen] = useState(false);
  useEffect(() => {
    if (!item) return;
    const a = item.actual ?? {};
    setMinutes(String(a.minutes ?? item.minutes ?? '')); setKm((a.km ?? item.km) ? String(distOut((a.km ?? item.km)!, lb)) : ''); setKg(a.kg ? String(loadOut(a.kg, lb)) : ''); setNote(a.note ?? ''); setRows((a.exercises ?? item.exercises ?? []).map((e) => toRow(e, lb))); setHow(item.status === 'partial' ? 'partial' : 'done'); setChosen(false);
  }, [item]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!item) return <Sheet open={false} onClose={onClose}>{null}</Sheet>;
  const workout = kindOf(item) === 'workout', weigh = item.kind === 'body' && /weigh/i.test(item.name);
  const n = (v: string) => { const x = typedNumber(v); return x && x > 0 ? x : undefined; };
  const weight = n(kg) && loadIn(n(kg)!, lb);
  const changeMinutes = (v: string) => { setMinutes(v); if (!chosen && item.minutes) setHow((n(v) ?? 0) < item.minutes * 0.9 ? 'partial' : 'done'); };
  const same = !item.status ? alreadyLogged(item, exercises, plans) : undefined;
  const dist = workout && HAS_DISTANCE.includes(activityOf(item));
  const missing = (workout && !n(minutes)) || (weigh && !(weight! >= 20 && weight! <= 400));
  const save = () => {
    if (missing || tappedTwice('done-save')) return;
    complete(item.id, { minutes: n(minutes), km: dist && n(km) ? distIn(n(km)!, lb) : undefined, kg: weigh ? weight : undefined, note: note.trim() || undefined, exercises: workout && rows.length ? rows.map((r) => fromRow(r, lb)).filter((e) => e.name) : undefined }, how);
    haptic([10, 30, 10]); toast(workout ? 'Added to your Diary' : 'Done', undo(item.id)); onClose();
  };
  return (
    <Sheet open onClose={onClose} title={item.name}>
      <div className="space-y-4 pb-2" data-testid="done-sheet">
        {same && (
          <div className="rounded-2xl bg-accent/10 p-4 text-[15px]" data-testid="same-activity">
            <p>Your Diary already has <b>{activityName(same)}, {same.minutes} min</b> that day. Is this it?</p>
            <button onClick={() => { matchTo(item.id, same); haptic(); toast('Matched', undo(item.id)); onClose(); }} className="btn-primary mt-3 w-full !h-11">Yes, that’s the one</button>
          </div>
        )}
        <Segmented full value={how} onChange={(v) => { setChosen(true); setHow(v); }} options={[{ value: 'done', label: 'All of it' }, { value: 'partial', label: 'Part of it' }]} />
        {(workout || item.minutes) && <div className="grid grid-cols-2 gap-3">
          <label className="block"><span className="label">Minutes{item.minutes ? ` (planned ${item.minutes})` : ''}</span><input inputMode="numeric" value={minutes} onChange={(e) => changeMinutes(e.target.value.replace(/\D/g, '').slice(0, 3))} className="field num" data-testid="done-minutes" /></label>
          {dist && <label className="block"><span className="label">Distance ({du})</span><input inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))} className="field num" /></label>}
        </div>}
        {weigh && <label className="block"><span className="label">Weight ({wu})</span><input inputMode="decimal" value={kg} onChange={(e) => setKg(e.target.value.replace(/[^\d.,]/g, '').slice(0, 5))} className="field num" data-testid="done-kg" /></label>}
        {workout && rows.length > 0 && <div><p className="label">What you did</p><ExerciseRows rows={rows} onChange={setRows} /></div>}
        {item.kind === 'body' && /measure|photo/i.test(item.name) && <button onClick={() => { onClose(); nav('/insights'); }} className="btn-ghost w-full">Open Progress to add {/photo/i.test(item.name) ? 'the photo' : 'your measurements'}</button>}
        <label className="block"><span className="label">{/review/i.test(item.name) ? 'How did the week go?' : 'Note'}</span><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="field" placeholder="Optional" /></label>
        <button onClick={save} disabled={missing} className="btn-primary w-full" data-testid="done-save">{missing ? (weigh ? 'Enter your weight' : 'Enter the minutes') : workout ? 'Add to my Diary' : 'Save'}</button>
      </div>
    </Sheet>
  );
}
