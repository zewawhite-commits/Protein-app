import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Trash2 } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { addDays, todayKey, weekOf } from '@/lib/dates';
import { SYMPTOMS, avgCycle, cycleStatus, type CycleSettings, type Flow, type Period } from '@/lib/cycle';
import { Sheet, cx } from '@/components/ui';
import { haptic, toast } from '@/components/fx';

const fmtDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Wellness → Period tracker. Optional, private, and deletable at any time. */
export default function Cycle() {
  const nav = useNavigate();
  const cycle = useStore((s) => s.settings.cycle);
  const update = useStore((s) => s.updateSettings);
  const set = (c: CycleSettings) => update({ cycle: { ...c, updatedAt: Date.now() } });
  const [editing, setEditing] = useState<{ i: number | null; p: Period } | null>(null);
  const today = todayKey();
  const on = !!cycle?.on;
  const periods = [...(cycle?.periods ?? [])].sort((a, b) => b.start.localeCompare(a.start));
  const status = cycleStatus(periods, today);
  const avg = avgCycle(periods);
  // From "Log period" in the + menu: open the log form straight away.
  const [params, setParams] = useSearchParams();
  useEffect(() => { if (on && params.get('log') === '1') { setEditing({ i: null, p: { start: today } }); setParams({}, { replace: true }); } }, [on, params, setParams, today]);

  function savePeriod() {
    if (!editing) return;
    const list = [...(cycle?.periods ?? [])];
    const p = { ...editing.p, end: editing.p.end && editing.p.end >= editing.p.start ? editing.p.end : undefined };
    if (editing.i == null) list.push(p); else list[list.findIndex((x) => x === periods[editing.i!])] = p;
    set({ ...(cycle ?? { on: true, periods: [] }), periods: list });
    haptic(); toast('Saved'); setEditing(null);
  }

  return (
    <div className="mx-auto min-h-dvh max-w-lg animate-fade-up px-5 pb-28">
      <header className="pt-safe flex items-center gap-3 pb-2">
        <button onClick={() => nav(-1)} className="-ml-2 grid h-11 w-11 place-items-center rounded-full active:bg-raised" aria-label="Back"><ArrowLeft size={22} /></button>
        <h1 className="text-[28px] font-extrabold tracking-tight">Period tracker</h1>
      </header>
      {!on ? (
        <div className="card p-5" data-testid="cycle-intro">
          <p className="text-[17px] font-bold">Optional, and only if it’s useful to you</p>
          <p className="mt-1 text-sm text-silver">Log your periods to see your cycle alongside your food, energy and cravings. It stays private, you can delete it any time, and the coach only sees it if you say so.</p>
          <button onClick={() => { haptic(); set({ on: true, aiConsent: false, periods: cycle?.periods ?? [] }); }} className="btn-primary mt-4 w-full" data-testid="cycle-on">Turn on period tracking</button>
        </div>
      ) : (
        <>
          <section className="card p-5">
            <p className="text-[13px] font-semibold uppercase tracking-wide text-silver">Today</p>
            <p className="mt-1 text-[22px] font-extrabold">{status.onPeriod ? 'On your period' : status.day ? `Cycle day ${status.day}` : 'No period logged yet'}</p>
            <div className="mt-3 grid grid-cols-7 gap-1 text-center" data-testid="cycle-week">
              {weekOf(today).map((d) => {
                const inP = periods.some((p) => d >= p.start && d <= (p.end ?? (p.start === d ? d : p.start)));
                const est = !inP && status.nextStart && d >= status.nextStart && d <= addDays(status.nextStart, 4);
                return (
                  <div key={d}>
                    <p className="text-[12px] text-dim">{new Date(`${d}T12:00:00`).toLocaleDateString(undefined, { weekday: 'narrow' })}</p>
                    <p className={cx('mx-auto mt-1 grid h-9 w-9 place-items-center rounded-full text-[14px] font-semibold', inP ? 'bg-[#F472B6] text-black' : est ? 'border border-dashed border-[#F472B6] text-[#F472B6]' : 'bg-raised', d === today && 'ring-2 ring-ink/60')}>{Number(d.slice(8))}</p>
                  </div>
                );
              })}
            </div>
            {status.nextStart && <p className="mt-3 text-sm text-silver">Next period around {fmtDate(status.nextStart)} <span className="text-dim">(estimate from your {avg}-day average)</span></p>}
            <button onClick={() => setEditing({ i: null, p: { start: today } })} className="btn-primary mt-4 w-full" data-testid="cycle-log">Log a period</button>
          </section>
          {periods.some((p) => p.flow === 'heavy') && <Link to="/goals" className="mt-3 block rounded-2xl bg-accent/10 px-4 py-3 text-sm font-semibold text-accent">Heavy periods can lower iron. Turn on Iron support in My goals →</Link>}
          <p className="mb-2 mt-6 px-1 text-[15px] font-semibold">History</p>
          {periods.length === 0 ? <p className="card p-4 text-sm text-silver">Nothing logged yet.</p> : (
            <div className="card divide-y divide-line p-1.5">
              {periods.map((p, i) => (
                <button key={p.start + i} onClick={() => setEditing({ i, p })} className="block w-full px-3 py-3 text-left">
                  <span className="block font-semibold">{fmtDate(p.start)}{p.end ? ` – ${fmtDate(p.end)}` : ''}</span>
                  <span className="block text-sm text-silver">{[p.flow && `${p.flow[0].toUpperCase()}${p.flow.slice(1)} flow`, ...(p.symptoms ?? [])].filter(Boolean).join(' · ') || 'Tap to add details'}</span>
                </button>
              ))}
            </div>
          )}
          <section className="card mt-6 p-4">
            <button role="switch" aria-checked={!!cycle?.aiConsent} onClick={() => { haptic(); set({ ...cycle!, aiConsent: !cycle?.aiConsent }); }} className="flex w-full items-center gap-3 text-left" data-testid="cycle-consent">
              <span className="min-w-0 flex-1"><span className="block font-semibold">Let the coach use this</span><span className="block text-sm text-silver">So advice about energy, cravings and iron fits where you are in your cycle. Off by default.</span></span>
              <span className={cx('relative h-8 w-14 shrink-0 rounded-full transition', cycle?.aiConsent ? 'bg-accent' : 'bg-line')}><span className={cx('absolute top-1 h-6 w-6 rounded-full bg-white shadow transition-all', cycle?.aiConsent ? 'left-7' : 'left-1')} /></span>
            </button>
          </section>
          <p className="mt-4 px-1 text-xs text-dim">Estimates come from your own logs. Not for contraception or diagnosis — talk to a doctor about anything unusual.</p>
          <div className="mt-4 flex gap-2">
            <button onClick={() => { set({ ...cycle!, on: false, aiConsent: false }); toast('Period tracking off. Your history is kept until you delete it.'); }} className="btn-ghost flex-1">Turn off</button>
            <button onClick={() => { if (confirm('Delete all your period data? This can’t be undone.')) { set({ on: false, aiConsent: false, periods: [] }); toast('Period data deleted'); } }} className="btn-ghost flex-1 !text-danger" data-testid="cycle-delete"><Trash2 size={16} /> Delete all</button>
          </div>
        </>
      )}
      <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing?.i == null ? 'Log a period' : 'Edit period'}>
        {editing && (
          <div className="space-y-4 pb-2">
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-sm"><span className="font-semibold">Started</span><input type="date" max={today} className="field mt-1" value={editing.p.start} onChange={(e) => setEditing({ ...editing, p: { ...editing.p, start: e.target.value } })} /></label>
              <label className="block text-sm"><span className="font-semibold">Ended <span className="font-normal text-silver">(optional)</span></span><input type="date" min={editing.p.start} className="field mt-1" value={editing.p.end ?? ''} onChange={(e) => setEditing({ ...editing, p: { ...editing.p, end: e.target.value || undefined } })} /></label>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold">Flow <span className="font-normal text-silver">(optional)</span></p>
              <div className="flex gap-2">{(['light', 'medium', 'heavy'] as Flow[]).map((f) => <button key={f} onClick={() => setEditing({ ...editing, p: { ...editing.p, flow: editing.p.flow === f ? undefined : f } })} className={cx('chip !h-10 flex-1 justify-center capitalize', editing.p.flow === f && 'chip-on')}>{f}</button>)}</div>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold">How you feel <span className="font-normal text-silver">(optional)</span></p>
              <div className="flex flex-wrap gap-2">{SYMPTOMS.map((s) => { const sel = editing.p.symptoms?.includes(s); return <button key={s} onClick={() => setEditing({ ...editing, p: { ...editing.p, symptoms: sel ? editing.p.symptoms!.filter((x) => x !== s) : [...(editing.p.symptoms ?? []), s] } })} className={cx('chip !h-9', sel && 'chip-on')}>{s}</button>; })}</div>
            </div>
            <button onClick={savePeriod} disabled={!editing.p.start} className="btn-primary w-full"><Check size={18} /> Save</button>
            {editing.i != null && <button onClick={() => { set({ ...cycle!, periods: (cycle?.periods ?? []).filter((x) => x !== periods[editing.i!]) }); setEditing(null); toast('Deleted'); }} className="btn-ghost w-full !text-danger"><Trash2 size={16} /> Delete this period</button>}
          </div>
        )}
      </Sheet>
    </div>
  );
}
