import { useCallback, useEffect, useState } from 'react';
import { aiHeaders } from '@/lib/premium';
import { NumField } from './NumField';
import { toast } from './fx';

type Values = Partial<Record<'kcal' | 'protein' | 'carbs' | 'fat', number>>;
interface Waiting { foodId: string; name: string; what: string[]; now: Values; should: Values; note: string; ids: number[]; people: number }
interface Fix { name: string; at: string; per100?: Values }
const ROWS: [keyof Values, string][] = [['kcal', 'Calories'], ['protein', 'Protein (g)'], ['carbs', 'Carbs (g)'], ['fat', 'Fat (g)']];

/** Owner only: foods people say are wrong. Nothing changes for anyone until a correction is published here. */
export function OwnerFoods() {
  const [d, setD] = useState<{ waiting: Waiting[]; fixes: Record<string, Fix> } | null>(null), [bad, setBad] = useState(false), [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setBad(false);
    try { const r = await fetch('/api/stats?foodReports=1', { headers: await aiHeaders() }); const j = r.ok ? await r.json() : null; if (!Array.isArray(j?.waiting)) throw new Error(); setD(j); } catch { setBad(true); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const act = async (foodFix: Record<string, unknown>, said: string) => {
    setBusy(true);
    try {
      const r = await fetch('/api/stats', { method: 'POST', headers: await aiHeaders(), body: JSON.stringify({ foodFix }) });
      const e = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(e.error ?? 'That didn’t save. Try again.');
      toast(said); await load();
    } catch (e) { toast((e as Error).message); }
    setBusy(false);
  };
  const done = Object.entries(d?.fixes ?? {}).filter(([, f]) => f.per100).sort((a, b) => b[1].at.localeCompare(a[1].at));
  return (
    <section className="mb-8" aria-label="Food corrections" data-testid="owner-foods">
      <h2 className="text-[19px] font-bold">Food corrections{d?.waiting.length ? ` (${d.waiting.length})` : ''}</h2>
      {bad ? <p className="mt-2 text-silver">Couldn’t load food reports. <button onClick={() => void load()} className="font-semibold text-accent">Try again</button></p>
        : !d ? <p className="mt-2 text-silver">Loading…</p>
          : !d.waiting.length ? <p className="mt-2 text-silver">Nothing waiting for you.</p>
            : <ul className="mt-2 divide-y divide-line">{d.waiting.map((w) => <Row key={w.foodId} w={w} busy={busy} act={act} />)}</ul>}
      {done.length > 0 && <details className="mt-3"><summary className="cursor-pointer py-2 font-semibold text-accent">Published corrections ({done.length})</summary>
        <ul className="divide-y divide-line">{done.map(([id, f]) => <li key={id} className="flex items-center gap-3 py-2"><span className="min-w-0 flex-1"><span className="block font-semibold">{f.name}</span><span className="num block text-[14px] text-silver">{ROWS.filter(([k]) => f.per100![k] != null).map(([k, l]) => `${l} ${f.per100![k]}`).join(' · ')}</span></span><button disabled={busy} onClick={() => void act({ action: 'undo', foodId: id, name: f.name }, 'Taken back')} className="h-11 font-semibold text-danger">Take back</button></li>)}</ul></details>}
    </section>
  );
}

function Row({ w, busy, act }: { w: Waiting; busy: boolean; act: (f: Record<string, unknown>, said: string) => Promise<void> }) {
  const [v, setV] = useState<Values>(w.should);
  const any = ROWS.some(([k]) => v[k] != null);
  return (
    <li className="py-4">
      <p className="font-semibold">{w.name}</p>
      <p className="text-[15px] text-silver">{w.what.join(', ')}{w.people > 1 ? ` · ${w.people} reports` : ''}</p>
      {w.note && <p className="mt-1 break-words text-[15px]">{w.note}</p>}
      <p className="mt-2 text-[14px] text-silver">For 100 g. Empty boxes stay as they are.</p>
      <div className="mt-1 grid grid-cols-2 gap-3">{ROWS.map(([k, l]) => <label key={k} className="block text-[14px] font-semibold">{l}<NumField value={v[k]} onValue={(x) => setV((s) => ({ ...s, [k]: x }))} placeholder={w.now[k] != null ? `Now ${w.now[k]}` : ''} className="field mt-1" /></label>)}</div>
      <div className="mt-3 flex gap-5 font-semibold">
        <button disabled={busy || !any} onClick={() => void act({ action: 'fix', foodId: w.foodId, name: w.name, ids: w.ids, now: w.now, per100: v }, 'Published for everyone')} className="h-11 text-accent disabled:opacity-40">Publish correction</button>
        <button disabled={busy} onClick={() => void act({ action: 'keep', foodId: w.foodId, name: w.name, ids: w.ids }, 'Kept as it is')} className="h-11 text-silver">It’s right</button>
      </div>
    </li>
  );
}
