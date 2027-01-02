import { useEffect, useMemo, useRef, useState } from 'react';
import { Mic, X } from 'lucide-react';
import { findExercise } from '@/data/exerciseLibrary';
import type { LiveExercise } from '@/lib/liveWorkout';
import { addSaid, parseSets, placeSets, type Known, type SaidRow } from '@/lib/saySets';
import { useUnits } from '@/lib/useUnits';
import { SR, type Recognizer } from './VoiceSheet';
import { Sheet, cx, fmt } from './ui';
import { haptic, toast } from './fx';

/** "Bench press, 3 sets of 10 at 60 kilos": shown back first, so nothing misheard is saved. */
export function SaySets({ open, onClose, now, known, make, onSave }: { open: boolean; onClose: () => void; now: LiveExercise[]; known: Known[]; make: (r: SaidRow) => LiveExercise; onSave: (next: (cur: LiveExercise[]) => LiveExercise[]) => void }) {
  const { lb, w, load } = useUnits();
  const [text, setText] = useState(''), [listening, setListening] = useState(false), [gone, setGone] = useState<number[]>([]);
  const rec = useRef<Recognizer | null>(null);
  const all = useMemo(() => placeSets(parseSets(text, lb ? 'lb' : 'kg'), now, known, findExercise), [text, lb, now, known]);
  const rows = all.filter((_, i) => !gone.includes(i));
  useEffect(() => { if (open) { setText(''); setGone([]); } else rec.current?.stop(); return () => rec.current?.stop(); }, [open]);
  const change = (t: string) => { setText(t); setGone([]); };
  function mic() {
    if (listening) { rec.current?.stop(); return; }
    if (!SR) return;
    const r = new SR(); r.lang = navigator.language || 'en-GB'; r.interimResults = true; r.continuous = false;
    r.onresult = (e) => change(Array.from(e.results).map((x) => x[0].transcript).join(' '));
    r.onend = () => { setListening(false); rec.current = null; };
    r.onerror = () => { setListening(false); toast('Didn’t catch that. Try again, or type it.'); };
    rec.current = r; setListening(true); haptic();
    try { r.start(); } catch { setListening(false); }
  }
  const total = rows.reduce((a, r) => a + (r.kind === 'cardio' ? 0 : r.said.sets), 0);
  return (
    <Sheet open={open} onClose={onClose} title="Say your sets">
      <div className="pb-2 pt-1" data-testid="say-sets">
        <div className="flex gap-2">
          <input className="field min-w-0 flex-1" value={text} onChange={(e) => change(e.target.value.slice(0, 300))} placeholder="Bench press, 3 sets of 10 at 60 kilos" aria-label="What did you do?" />
          {SR && <button type="button" onClick={mic} className={cx('grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full bg-raised', listening && 'animate-pulse bg-primary text-on-primary')} aria-label={listening ? 'Stop listening' : 'Say your sets'}><Mic size={19} /></button>}
        </div>
        {rows.length > 0 ? (
          <ul className="mt-4 divide-y divide-line">
            {all.map((r, i) => (gone.includes(i) ? null : (
              <li key={i} className="flex min-h-14 items-center gap-3 py-2" data-testid="said-row">
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{r.name}</span>
                  <span className="num text-[14px] text-silver">{r.kind === 'cardio' ? (r.said.seconds ? `${fmt((r.said.sets * r.said.seconds) / 60, 1)} min` : 'Say how long it took') : [`${r.said.sets} × ${r.said.reps ?? `${r.said.seconds} s`}`, r.said.kg && `${fmt(load(r.said.kg)!, 1)} ${w}`].filter(Boolean).join(' · ')}{r.unknown ? ' · saved in your words' : ''}</span></span>
                <button onClick={() => setGone((g) => [...g, i])} className="grid h-11 w-11 place-items-center text-dim" aria-label={`Leave out ${r.name}`}><X size={16} /></button>
              </li>
            )))}
          </ul>
        ) : text.trim() && !listening && <p className="mt-3 text-[14px] text-silver">Say the exercise and the reps, like “squats, 3 sets of 8 at 50 kilos”.</p>}
        <button disabled={!rows.length} onClick={() => { onSave((cur) => addSaid(cur, rows, make)); haptic([10, 30, 10]); toast(total ? `${total} ${total === 1 ? 'set' : 'sets'} saved` : 'Saved'); onClose(); }} className="btn-primary mt-4 w-full" data-testid="save-said">Save</button>
      </div>
    </Sheet>
  );
}
