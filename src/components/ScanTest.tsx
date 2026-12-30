import { useEffect, useRef, useState } from 'react';
import { loadAllFoods, loadFoodDb } from '@/lib/foods';
import { canScan, LIMIT_USD, loadTest, PLATES, runTest, score } from '@/lib/scanTest';
import { fmt } from './ui';

/** Owner only: how close the photo scanner gets to meals that were weighed. Never spends more than LIMIT_USD. */
export function ScanTest() {
  const [s, setS] = useState(loadTest);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const stop = useRef(false);
  useEffect(() => { void loadFoodDb().then(loadAllFoods).catch(() => undefined); return () => { stop.current = true; }; }, []);
  const go = async () => {
    stop.current = false; setBusy(true); setMsg('');
    try { await loadFoodDb(); await loadAllFoods(); setMsg((await runTest(setS, () => stop.current)) ?? ''); } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
  };
  const r = score(s.done), left = PLATES.length - s.done.length;
  return (
    <section className="card mt-4 p-5" aria-label="Scan accuracy test" data-testid="scan-test">
      <p className="font-bold">Scan accuracy test</p>
      <p className="mt-1 text-sm text-silver">Scans {PLATES.length} photos of weighed meals and compares the calories. Uses your Claude credit and stops before ${LIMIT_USD.toFixed(2)}.</p>
      <p className="num mt-3 text-sm"><b>{s.done.length}</b> of {PLATES.length} scanned · <b>${s.spent.toFixed(2)}</b> of ${LIMIT_USD.toFixed(2)} used</p>
      {r.n > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          {([[`${fmt(r.kcalOff)} kcal`, 'average miss'], [`${fmt(r.gramsPct)}%`, 'weight miss'], [`${r.within25} of ${r.n}`, 'within 25%']] as const).map(([v, l]) => <div key={l} className="rounded-2xl bg-raised p-3"><p className="num font-bold">{v}</p><p className="text-xs text-silver">{l}</p></div>)}
        </div>
      )}
      {left > 0 && (busy
        ? <button onClick={() => { stop.current = true; }} className="btn-ghost mt-4 w-full">Stop after this one</button>
        : <button onClick={() => void go()} disabled={!canScan(s)} className="btn-primary mt-4 w-full disabled:opacity-50">{s.done.length ? 'Carry on' : 'Start the test'}</button>)}
      {msg && <p role="status" className="mt-3 text-sm text-silver">{msg}</p>}
      {s.done.length > 0 && (
        <ul className="mt-4 divide-y divide-ink/5">
          {s.done.map((d) => { const p = PLATES.find((x) => x.id === d.id)!; return (
            <li key={d.id} className="flex items-center gap-3 py-2.5 text-sm">
              <img src={`${import.meta.env.BASE_URL}scan-test/${d.id}.jpg`} alt="" className="h-12 w-12 rounded-xl object-cover" loading="lazy" />
              <span className="min-w-0 flex-1 truncate">{d.foods.map((f) => f.name).join(', ')}</span>
              <span className="num shrink-0 text-right">{d.kcal}<span className="block text-xs text-silver">true {p.kcal}</span></span>
            </li>); })}
        </ul>
      )}
      <p className="mt-3 text-xs text-silver">Photos: Nutrition5k, Google Research (CC BY 4.0).</p>
    </section>
  );
}
