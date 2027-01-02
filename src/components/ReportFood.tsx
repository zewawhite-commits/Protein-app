import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { aiHeaders } from '@/lib/premium';
import { rememberReport } from '@/lib/foodFixes';
import { splitName } from '@/lib/foods';
import type { Food } from '@/lib/types';
import { NumField } from './NumField';
import { Sheet, cx } from './ui';
import { haptic, toast } from './fx';

const WHAT = [['calories', 'Calories'], ['protein', 'Protein'], ['carbs', 'Carbs'], ['fat', 'Fat'], ['serving', 'Serving size'], ['ingredients', 'Ingredients'], ['product', 'Wrong product'], ['name', 'Name'], ['other', 'Something else']] as const;
type What = (typeof WHAT)[number][0];
const BOX: [What, 'kcal' | 'protein' | 'carbs' | 'fat', string][] = [['calories', 'kcal', 'Calories (kcal)'], ['protein', 'protein', 'Protein (g)'], ['carbs', 'carbs', 'Carbs (g)'], ['fat', 'fat', 'Fat (g)']];

/** "Something wrong with this food": what's wrong, the right figure if they know it, and a note. */
export function ReportFood({ food, open, onClose, onSent }: { food: Food; open: boolean; onClose: () => void; onSent: () => void }) {
  const [what, setWhat] = useState<What[]>([]), [should, setShould] = useState<Record<string, number | undefined>>({}), [note, setNote] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setWhat([]); setShould({}); setNote(''); } }, [open]);
  const name = splitName(food.name).title, p = food.per100;
  const send = async () => {
    setBusy(true);
    try {
      const right = Object.fromEntries(BOX.filter(([w, k]) => what.includes(w) && should[k] != null).map(([, k]) => [k, should[k]]));
      const r = await fetch('/api/feedback', { method: 'POST', headers: await aiHeaders(), body: JSON.stringify({ type: 'food-report', foodId: food.id, name: food.name, what, now: { kcal: p.kcal, protein: p.protein, carbs: p.carbs, fat: p.fat }, should: right, note }) });
      const d = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(d.error ?? 'That didn’t send. Try again.');
      rememberReport(food.id, name); haptic([10, 30, 10]); onSent(); onClose();
      toast('Thank you. We’ll check it and tell you here.');
    } catch (e) { toast(navigator.onLine ? (e as Error).message : 'You’re offline. Try again when you’re connected.'); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title="What’s wrong?">
      <div data-testid="report-food">
        <p className="text-[15px] font-semibold">{name}</p>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="What’s wrong?">
          {WHAT.map(([k, l]) => <button key={k} aria-pressed={what.includes(k)} onClick={() => { haptic(); setWhat((w) => (w.includes(k) ? w.filter((x) => x !== k) : [...w, k])); }} className={cx('chip !h-11', what.includes(k) && 'chip-on')}>{l}</button>)}
        </div>
        {BOX.some(([w]) => what.includes(w)) && (
          <div className="mt-4"><p className="text-[14px] text-silver">If you know the right figure, add it for 100 g.</p>
            <div className="mt-2 grid grid-cols-2 gap-3">{BOX.filter(([w]) => what.includes(w)).map(([, k, l]) => (
              <label key={k} className="block text-[14px] font-semibold">{l}<NumField value={should[k]} onValue={(v) => setShould((s) => ({ ...s, [k]: v }))} placeholder={p[k] != null ? `Now ${Math.round(p[k]! * 10) / 10}` : ''} className="field mt-1" /></label>))}</div></div>
        )}
        <label className="mt-4 block text-[14px] font-semibold">Anything to add? (optional)<textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={2} className="field mt-1 !h-auto resize-none py-3" placeholder="e.g. My pack from June says 210 calories" /></label>
        <button disabled={!what.length || busy} onClick={() => void send()} className="btn-primary mt-4 w-full" data-testid="report-send">{busy ? 'Sending…' : what.length ? 'Send' : 'Pick what’s wrong'}</button>
        <Link to="/food-reports" onClick={onClose} className="mt-2 flex min-h-11 items-center justify-center text-[14px] font-semibold text-accent">See what you’ve reported</Link>
      </div>
    </Sheet>
  );
}
