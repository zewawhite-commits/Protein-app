import { typedNumber } from '@/lib/typed';
import { distIn, distOut, loadIn, loadOut, useUnits } from '@/lib/useUnits';
import { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { IDEAS, activityOf, CATS } from '@/lib/weekPlan';
import type { PlanKind, PlannedExercise, ScheduledWorkout } from '@/lib/schedule';
import { HAS_DISTANCE, type ExerciseType } from '@/lib/exercise';
import { planDay } from '../DiaryOrPlan';
import { Sheet, cx } from '../ui';
import { haptic, tappedTwice, toast } from '../fx';

const num = (v: string) => { const x = typedNumber(v); return x && x > 0 ? x : undefined; };
type Row = { name: string; sets: string; reps: string; kg: string; rest: string };
export const toRow = (e: PlannedExercise, lb = false): Row => ({ name: e.name, sets: String(e.sets ?? ''), reps: String(e.reps ?? ''), kg: e.kg ? String(loadOut(e.kg, lb)) : '', rest: String(e.rest ?? '') });
export const fromRow = (r: Row, lb = false): PlannedExercise => ({ name: r.name.trim(), sets: num(r.sets), reps: num(r.reps), kg: num(r.kg) && loadIn(num(r.kg)!, lb), rest: num(r.rest) });

/** Exercise names with sets, reps, weight and rest. */
export function ExerciseRows({ rows, onChange }: { rows: Row[]; onChange: (r: Row[]) => void }) {
  const set = (i: number, p: Partial<Row>) => onChange(rows.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const { w } = useUnits();
  const box = (i: number, k: 'sets' | 'reps' | 'kg' | 'rest', label: string) => (
    <label className="min-w-0 flex-1"><span className="block text-center text-[12px] text-silver">{label}</span>
      <input inputMode="decimal" value={rows[i][k]} onChange={(e) => set(i, { [k]: e.target.value.replace(/[^\d.,]/g, '').slice(0, 5) })} className="num h-11 w-full rounded-xl bg-bg text-center text-[16px] font-bold outline-none focus:ring-2 focus:ring-accent" aria-label={`${rows[i].name || 'Exercise'}: ${label.toLowerCase()}`} /></label>
  );
  return (
    <div data-testid="exercise-rows">
      {rows.map((r, i) => (
        <div key={i} className="mb-2 rounded-2xl bg-raised p-3">
          <div className="flex items-center gap-2">
            <input value={r.name} onChange={(e) => set(i, { name: e.target.value })} maxLength={60} placeholder="Exercise, like squats" className="h-11 min-w-0 flex-1 bg-transparent text-[16px] font-semibold outline-none" aria-label={`Exercise ${i + 1}`} />
            <button onClick={() => onChange(rows.filter((_, j) => j !== i))} className="grid h-11 w-11 shrink-0 place-items-center text-dim" aria-label={`Remove ${r.name || 'exercise'}`}><X size={17} /></button>
          </div>
          <div className="flex gap-2">{box(i, 'sets', 'Sets')}{box(i, 'reps', 'Reps')}{box(i, 'kg', w === 'lb' ? 'Lb' : 'Kg')}{box(i, 'rest', 'Rest (s)')}</div>
        </div>
      ))}
      <button onClick={() => { haptic(); onChange([...rows, { name: '', sets: '3', reps: '10', kg: '', rest: '' }]); }} className="flex h-11 items-center gap-1.5 text-[15px] font-semibold text-accent" data-testid="add-exercise"><Plus size={17} /> Add an exercise</button>
    </div>
  );
}

/** Put something on a day, or change it. Planning never adds anything to the Diary's totals. */
export function PlanSheet({ open, kind, date, item, onClose }: { open: boolean; kind: PlanKind; date: string; item?: ScheduledWorkout | null; onClose: () => void }) {
  const { lb } = useUnits();
  const save = useStore((s) => s.scheduleWorkout);
  const routines = useStore((s) => s.routines);
  const plans = useStore((s) => s.scheduledWorkouts);
  const [name, setName] = useState('');
  const [activity, setActivity] = useState<ExerciseType | undefined>();
  const [routineId, setRoutineId] = useState<string | undefined>();
  const [minutes, setMinutes] = useState('');
  const [km, setKm] = useState('');
  const [time, setTime] = useState('');
  const [note, setNote] = useState('');
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    if (!open) return;
    setName(item?.name ?? ''); setActivity(item?.activity); setRoutineId(item?.routineId); setMinutes(String(item?.minutes ?? '')); setKm(item?.km ? String(distOut(item.km, lb)) : ''); setTime(item?.time ?? ''); setNote(item?.note ?? ''); setRows((item?.exercises ?? []).map((e) => toRow(e, lb)));
  }, [open, item]); // eslint-disable-line react-hooks/exhaustive-deps
  const workout = kind === 'workout';
  const mine = [...new Set(plans.filter((p) => (p.kind ?? 'workout') === kind).map((p) => p.name))].filter((n) => !IDEAS[kind].some((i) => i.name === n)).slice(-6);
  const type = activityOf({ name, activity });
  const label = CATS.find((c) => c.id === kind)?.label ?? '';
  const submit = () => {
    if (!name.trim() || tappedTwice('plan-save')) return;
    const exercises = rows.map((r) => fromRow(r, lb)).filter((e) => e.name);
    save({ ...(item ?? {}), id: item?.id, date: item?.date ?? date, name: name.trim().slice(0, 60), ...(kind !== 'workout' ? { kind } : {}), activity: workout ? activity : undefined, routineId, minutes: num(minutes), km: workout && HAS_DISTANCE.includes(type) && num(km) ? distIn(num(km)!, lb) : undefined, time: time || undefined, note: note.trim().slice(0, 300) || undefined, exercises: workout && exercises.length ? exercises : undefined });
    haptic(); toast(item ? 'Saved' : `${name.trim()} planned for ${planDay(date)}`); onClose();
  };
  const chip = (text: string, on: boolean, run: () => void) => <button key={text} onClick={() => { haptic(); run(); }} aria-pressed={on} className={cx('chip !h-11 text-[14px]', on && 'chip-on')}>{text}</button>;
  return (
    <Sheet open={open} onClose={onClose} title={item ? 'Change this' : `${label}, ${planDay(date)}`}>
      <div className="space-y-4 pb-2" data-testid="plan-sheet">
        {!item && (IDEAS[kind].length > 0 || mine.length > 0 || (workout && routines.length > 0)) && (
          <div className="flex flex-wrap gap-2">
            {workout && routines.map((r) => chip(r.name, routineId === r.id, () => { setRoutineId(r.id); setName(r.name); setActivity('weights'); setRows([]); }))}
            {mine.map((n) => chip(n, name === n, () => { setName(n); setRoutineId(undefined); setActivity(undefined); }))}
            {IDEAS[kind].map((i) => chip(i.name, name === i.name, () => { setName(i.name); setActivity(i.activity); setRoutineId(undefined); }))}
          </div>
        )}
        <label className="block"><span className="label">{kind === 'supplement' ? 'What you take' : 'Name'}</span>
          <input value={name} onChange={(e) => { setName(e.target.value); setRoutineId(undefined); if (!item) setActivity(undefined); }} maxLength={60} className="field" placeholder={kind === 'supplement' ? 'As your doctor or the pack says' : 'Or type your own'} data-testid="plan-name" /></label>
        <div className="grid grid-cols-2 gap-3">
          {kind !== 'supplement' && kind !== 'body' && <label className="block"><span className="label">Minutes</span><input inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, '').slice(0, 3))} className="field num" placeholder="Optional" data-testid="plan-minutes" /></label>}
          <label className="block"><span className="label">Time</span><input type="time" value={time} onChange={(e) => setTime(e.target.value)} className="field" data-testid="plan-time" /></label>
          {workout && HAS_DISTANCE.includes(type) && <label className="block"><span className="label">Distance ({lb ? 'mi' : 'km'})</span><input inputMode="decimal" value={km} onChange={(e) => setKm(e.target.value.replace(/[^\d.,]/g, '').slice(0, 6))} className="field num" placeholder="Optional" /></label>}
        </div>
        {workout && !routineId && <div><p className="label">Exercises</p><ExerciseRows rows={rows} onChange={setRows} /></div>}
        <label className="block"><span className="label">Note</span><input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} className="field" placeholder="Optional" /></label>
        <button onClick={submit} disabled={!name.trim()} className="btn-primary w-full" data-testid="plan-save">{item ? 'Save' : 'Add to my week'}</button>
      </div>
    </Sheet>
  );
}
