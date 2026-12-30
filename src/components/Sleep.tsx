import { useEffect, useState } from 'react';
import { Moon, Pencil, Plus, Trash2, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { hoursBetween } from '@/lib/water';
import { haptic, toast } from './fx';
import { Sheet, Segmented, cx } from './ui';
import type { SleepEntry } from '@/lib/types';
import { hasSleep, napHours, sleepAverage, sleepTotal } from '@/lib/sleep';

export const fmtSleep = (h: number) => { const m = Math.round(h * 60); return m > 0 && m < 60 ? `${m}m` : `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ''}`; };

const QUALITY: { v: NonNullable<SleepEntry['quality']>; label: string }[] = [{ v: 'poor', label: 'Poor' }, { v: 'ok', label: 'Okay' }, { v: 'good', label: 'Good' }];
const QTONE = { poor: 'bg-[#E5484D]/12 text-[#C93A3F]', ok: 'bg-[#F5A623]/15 text-[#B7791F]', good: 'bg-primary/15 text-primary' } as const;

/** Last night's sleep and any naps, on Home. Tap to enter or edit it; it's saved for the day you woke up. */
export function SleepCard({ date, bare, first }: { date: string; /** Inside the shared Water and sleep card. */ bare?: boolean; /** Nothing above it in that card. */ first?: boolean }) {
  const saved = useStore((s) => s.sleep?.[date]);
  const all = useStore((s) => s.sleep ?? {});
  const removeNap = useStore((s) => s.removeNap);
  const goal = useStore((s) => s.settings.sleepGoalH) ?? 8;
  const [open, setOpen] = useState<'night' | 'nap' | null>(null);
  const week = sleepAverage(all, date);
  const entry = hasSleep(saved) ? saved : undefined;
  const night = !!entry?.hours;
  const naps = entry?.naps ?? [];
  const total = sleepTotal(entry);
  const show = (k: 'night' | 'nap') => { haptic(); setOpen(k); };
  return (
    <section className={bare ? cx('p-5', !first && 'border-t border-line') : 'card mt-4 p-5'} aria-label="Sleep" data-testid="sleep-card">
      <button onClick={() => show('night')} className="block w-full text-left" aria-label={night ? 'Edit sleep' : 'Log sleep'}>
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="grid h-10 w-10 place-items-center rounded-full bg-[#7C6BD6]/15 text-[#6A58C9]"><Moon size={19} /></span>
            <p className="font-semibold">Sleep</p>
          </div>
          {night && entry?.quality && <span className={cx('rounded-full px-3 py-1 text-[13px] font-semibold', QTONE[entry.quality])}>{QUALITY.find((q) => q.v === entry.quality)?.label}</span>}
        </div>
        {entry ? (
          <>
            <p className="num mt-3 text-[28px] font-extrabold leading-none" data-testid="sleep-total">{fmtSleep(total)} <span className="text-[15px] font-medium text-silver">/ {goal}h goal</span></p>
            {naps.length > 0
              ? <p className="mt-1 text-[13px] text-silver">{night ? `Night ${fmtSleep(entry.hours)} + naps ${fmtSleep(napHours(entry))}` : 'Naps only. Tap to add your night.'}</p>
              : entry.bed && entry.wake && <p className="mt-1 text-[13px] text-silver">{entry.bed} to {entry.wake}</p>}
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-raised">
              <div className="h-full rounded-full bg-[#7C6BD6] transition-all" style={{ width: `${Math.min(100, (total / goal) * 100)}%` }} />
            </div>
          </>
        ) : <p className="mt-2 text-[14px] text-silver">How did you sleep last night? Tap to log it.</p>}
      </button>
      {naps.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Naps">
          {naps.map((n) => (
            <li key={n.id} className="flex h-9 items-center gap-1 rounded-full bg-raised pl-3.5 text-[13px] font-semibold" data-testid="nap">
              Nap {fmtSleep(n.minutes / 60)}{n.start ? ` · ${n.start}` : ''}
              <button onClick={() => { haptic(); removeNap(date, n.id); toast('Nap removed'); }} className="hit grid h-9 w-9 place-items-center text-dim" aria-label={`Remove ${n.minutes} minute nap`}><X size={14} /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-3 flex items-center justify-between gap-2">
        <span className="min-w-0 text-[13px] text-silver">{week && week.nights > 1 ? `Average ${fmtSleep(week.avg)} a night` : ''}</span>
        <span className="flex shrink-0 gap-2">
          <button onClick={() => show('nap')} className="chip !px-3.5 text-[14px]" data-testid="add-nap"><Plus size={14} /> Nap</button>
          <button onClick={() => show('night')} className="chip !px-3.5 text-[14px]"><Pencil size={14} /> {night ? 'Edit' : 'Log sleep'}</button>
        </span>
      </div>
      <SleepSheet date={date} open={open === 'night'} onClose={() => setOpen(null)} />
      <NapSheet date={date} open={open === 'nap'} onClose={() => setOpen(null)} />
    </section>
  );
}

const NAP_MINUTES = [15, 20, 30, 45, 60, 90];

function NapSheet({ date, open, onClose }: { date: string; open: boolean; onClose: () => void }) {
  const add = useStore((s) => s.addNap);
  const [m, setM] = useState('');
  const [start, setStart] = useState('');
  useEffect(() => { if (open) { setM(''); setStart(''); } }, [open]);
  const n = Number(m);
  const valid = n >= 1 && n <= 360;
  const save = () => { if (!valid) return; haptic(15); add(date, n, start || undefined); toast(`Nap saved: ${fmtSleep(n / 60)}`); onClose(); };
  return (
    <Sheet open={open} onClose={onClose} title="Add a nap">
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="How long">
        {NAP_MINUTES.map((x) => <button key={x} onClick={() => setM(String(x))} aria-pressed={n === x} className={cx('chip !h-11 justify-center', n === x && 'chip-on')}>{fmtSleep(x / 60)}</button>)}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <label className="block"><span className="text-[13px] text-silver">Minutes</span><input inputMode="numeric" value={m} onChange={(e) => setM(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder="30" className="field mt-1" data-testid="nap-minutes" /></label>
        <label className="block"><span className="text-[13px] text-silver">Started (optional)</span><input type="time" value={start} onChange={(e) => setStart(e.target.value)} className="field mt-1" /></label>
      </div>
      {n > 360 && <p className="mt-2 text-[13px] text-silver">Naps can be up to 6 hours. Log anything longer as sleep.</p>}
      <button onClick={save} disabled={!valid} className="btn-primary mt-5 w-full" data-testid="save-nap">Save nap</button>
    </Sheet>
  );
}

function SleepSheet({ date, open, onClose }: { date: string; open: boolean; onClose: () => void }) {
  const saved = useStore((s) => s.sleep?.[date]);
  const entry = saved?.hours ? saved : undefined;
  const log = useStore((s) => s.logSleep);
  const [mode, setMode] = useState<'times' | 'total'>('times');
  const [bed, setBed] = useState('23:00');
  const [wake, setWake] = useState('07:00');
  const [h, setH] = useState('');
  const [m, setM] = useState('');
  const [q, setQ] = useState<SleepEntry['quality']>();
  useEffect(() => {
    if (!open) return;
    setQ(entry?.quality);
    if (entry?.bed && entry.wake) { setMode('times'); setBed(entry.bed); setWake(entry.wake); }
    else if (entry) { setMode('total'); setH(String(Math.floor(entry.hours))); setM(String(Math.round((entry.hours % 1) * 60))); }
  }, [open, entry]);
  const hours = mode === 'times' ? hoursBetween(bed, wake) : (Number(h || 0) + Number(m || 0) / 60) || null;
  const valid = hours != null && hours > 0 && hours <= 16;
  const save = () => {
    if (!valid) { toast('Enter between a few minutes and 16 hours'); return; }
    haptic(15);
    log(date, hours, q, mode === 'times' ? { bed, wake } : undefined);
    toast(`Sleep saved: ${fmtSleep(hours)}`);
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title={entry ? 'Edit sleep' : 'Log sleep'}>
      <Segmented full value={mode} onChange={setMode} options={[{ value: 'times', label: 'Bed and wake time' }, { value: 'total', label: 'Total hours' }]} />
      {mode === 'times' ? (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="block"><span className="text-[13px] text-silver">Went to sleep</span><input type="time" value={bed} onChange={(e) => setBed(e.target.value)} className="field mt-1" /></label>
          <label className="block"><span className="text-[13px] text-silver">Woke up</span><input type="time" value={wake} onChange={(e) => setWake(e.target.value)} className="field mt-1" /></label>
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <label className="block"><span className="text-[13px] text-silver">Hours</span><input inputMode="numeric" value={h} onChange={(e) => setH(e.target.value.replace(/\D/g, '').slice(0, 2))} placeholder="7" className="field mt-1" /></label>
          <label className="block"><span className="text-[13px] text-silver">Minutes</span><input inputMode="numeric" value={m} onChange={(e) => setM(e.target.value.replace(/\D/g, '').slice(0, 2))} placeholder="30" className="field mt-1" /></label>
        </div>
      )}
      <p className="num mt-3 text-center text-[15px] font-semibold">{valid ? `Total: ${fmtSleep(hours!)}` : ' '}</p>
      <p className="mt-4 text-[15px] font-bold">How did you sleep?</p>
      <div className="mt-2 grid grid-cols-3 gap-2" role="group" aria-label="Sleep quality">
        {QUALITY.map((x) => <button key={x.v} onClick={() => setQ(q === x.v ? undefined : x.v)} aria-pressed={q === x.v} className={cx('chip !h-11 justify-center', q === x.v && 'chip-on')}>{x.label}</button>)}
      </div>
      <button onClick={save} disabled={!valid} className="btn-primary mt-5 w-full">Save sleep</button>
      {entry && <button onClick={() => { haptic(); log(date, null); toast('Sleep removed'); onClose(); }} className="btn-ghost mt-2 w-full text-[#C93A3F]"><Trash2 size={15} /> Remove this night</button>}
    </Sheet>
  );
}
