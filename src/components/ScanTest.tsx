import { useEffect, useRef, useState } from 'react';
import { loadAllFoods, loadFoodDb } from '@/lib/foods';
import { canScan, LIMIT_USD, loadTest, PLATES, runTest, score } from '@/lib/scanTest';
import { CHECKS, loadChecks, runChecks } from '@/lib/aiCheck';
import { aiHeaders } from '@/lib/premium';
import { toast } from './fx';
import { fmt } from './ui';

/** Owner only: real Coach and meal plan answers, then how close the scanner gets to weighed meals. Never spends more than LIMIT_USD. */
export function ScanTest() {
  const [s, setS] = useState(loadTest);
  const [checks, setChecks] = useState(loadChecks);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [saved, setSaved] = useState<boolean | null>(null);
  const stop = useRef(false);
  useEffect(() => { void loadFoodDb().then(loadAllFoods).catch(() => undefined); return () => { stop.current = true; }; }, []);
  const go = async () => {
    stop.current = false; setBusy(true); setMsg('');
    try { await loadFoodDb(); await loadAllFoods(); const halt = await runChecks((x, c) => { setS(x); setChecks(c); }, () => stop.current); setMsg(halt ?? (await runTest(setS, () => stop.current)) ?? ''); } catch (e) { setMsg((e as Error).message); }
    setBusy(false);
    // Kept on the server too, so nothing has to be copied or sent by hand.
    const results = { at: new Date().toISOString(), spent: loadTest().spent, checks: loadChecks(), scans: loadTest().done };
    if (results.checks.length || results.scans.length) { const ok = await aiHeaders().then((headers) => fetch('/api/stats', { method: 'POST', headers, body: JSON.stringify({ aiTest: results }) })).then((x) => x.ok, () => false); setSaved(ok); }
  };
  const r = score(s.done), left = PLATES.length - s.done.length + CHECKS.length - checks.length;
  const copy = () => {
    const lines = [`Used $${s.spent.toFixed(2)}`, ...checks.map((c) => `${c.ok ? 'PASS' : c.ok === false ? 'FAIL' : 'READ'} ${c.id}: ${c.why}\n${c.answer}`),
      ...(r.n ? [`Scans ${r.n}: ${fmt(r.kcalOff)} kcal average miss (${fmt(r.kcalPct)}%), weight ${fmt(r.gramsPct)}%, leans ${fmt(r.lean)}%, ${r.within25} within 25%`] : []),
      ...s.done.map((d) => { const p = PLATES.find((x) => x.id === d.id)!; return `#${d.id} ${d.kcal} kcal, ${d.grams} g (true ${p.kcal} kcal, ${p.grams} g): ${d.foods.map((f) => `${f.name} ${f.grams} g [${f.record}]`).join('; ')}`; })];
    void navigator.clipboard.writeText(lines.join('\n\n')).then(() => toast('Copied. Paste it to Claude.'), () => toast('Couldn’t copy. Take a screenshot instead.'));
  };
  return (
    <section className="card mt-4 p-5" aria-label="Real AI test" data-testid="scan-test">
      <p className="font-bold">Real AI test</p>
      <p className="mt-1 text-sm text-silver">Checks Coach, one meal plan and {PLATES.length} photos of weighed meals. Uses your Claude credit and stops before ${LIMIT_USD.toFixed(2)}.</p>
      <p className="num mt-3 text-sm"><b>{s.done.length}</b> of {PLATES.length} scanned · <b>${s.spent.toFixed(2)}</b> of ${LIMIT_USD.toFixed(2)} used</p>
      {r.n > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          {([[`${fmt(r.kcalOff)} kcal`, 'average miss'], [`${fmt(r.gramsPct)}%`, 'weight miss'], [`${r.within25} of ${r.n}`, 'within 25%']] as const).map(([v, l]) => <div key={l} className="rounded-2xl bg-raised p-3"><p className="num font-bold">{v}</p><p className="text-xs text-silver">{l}</p></div>)}
        </div>
      )}
      {left > 0 && (busy
        ? <button onClick={() => { stop.current = true; }} className="btn-ghost mt-4 w-full">Stop after this one</button>
        : <button onClick={() => void go()} disabled={!canScan(s) && checks.length === CHECKS.length} className="btn-primary mt-4 w-full disabled:opacity-50">{s.done.length || checks.length ? 'Carry on' : 'Start the test'}</button>)}
      {msg && <p role="status" className="mt-3 text-sm text-silver">{msg}</p>}
      {saved && !busy && <p role="status" className="mt-3 text-sm text-silver">Results saved. Tell Claude the test is done.</p>}
      {(checks.length > 0 || s.done.length > 0) && !busy && !saved && <button onClick={copy} className="btn-ghost mt-3 w-full">Copy the results</button>}
      {checks.length > 0 && (
        <ul className="mt-4 divide-y divide-ink/5" data-testid="ai-checks">
          {checks.map((c) => (
            <li key={c.id} className="py-2.5 text-sm">
              <p className="flex justify-between gap-3"><b>{CHECKS.find((x) => x.id === c.id)?.label}</b><span className={c.ok ? 'text-accent' : c.ok === false ? 'text-danger' : 'text-warn'}>{c.ok ? 'Passed' : c.ok === false ? 'Failed' : 'Read it'}</span></p>
              <p className="text-silver">{c.why}</p>
              <details className="mt-1"><summary className="cursor-pointer py-1 text-accent">See the answer</summary><p className="whitespace-pre-wrap text-silver">{c.answer}</p></details>
            </li>))}
        </ul>
      )}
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
