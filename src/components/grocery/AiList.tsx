import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Loader2, Minus, Plus, RotateCcw, TriangleAlert, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { useCoachContext } from '@/pages/Coach';
import { aiHeaders } from '@/lib/premium';
import { applyPantry, makeItem, mergeItems, newList, periodText, UNIT_LABEL, UNITS, type GroceryItem, type GroceryList, type GroceryUnit, type ListPeriod } from '@/lib/grocery';
import { AISLE_ORDER, type Aisle } from '@/lib/mealPlan';
import type { GroceryAiItem, GroceryAiResult } from '@/lib/groceryAi';
import { cx } from '@/components/ui';
import { haptic, toast } from '@/components/fx';

const IDEAS = ['High-protein meals for one, for the week', 'Family dinners for 4, quick to cook', 'Vegetarian lunches to take to work', 'Healthy breakfasts and snacks', 'Meal prep for the gym: chicken, rice and vegetables'];
const DIETS = ['Vegetarian', 'Vegan', 'Pescatarian', 'Halal', 'Kosher', 'Gluten-free', 'Dairy-free', 'High protein', 'Low carb'];
const BUDGETS = [['tight', 'Tight'], ['moderate', 'Moderate'], ['flexible', 'Flexible']] as const;
type Row = GroceryAiItem & { on: boolean; key: number };

/**
 * Optional AI help. New list: describe what you need → suggestions. Existing list: "Organise with AI"
 * sorts what you're buying into shelves and suggests anything missing. Every suggestion is shown
 * first to accept, change or reject; nothing is added on its own. The rest of Grocery never needs AI.
 */
export function AiList({ list, draft, onBack, onDone }: {
  list?: GroceryList;
  draft?: { name: string; period?: ListPeriod; from?: string; to?: string };
  onBack: () => void;
  onDone: (id: string) => void;
}) {
  const context = useCoachContext();
  const profile = useStore((s) => s.profile);
  const save = useStore((s) => s.saveGroceryList);
  const organise = !!list;
  const span = (f?: string, t?: string) => (f && t ? Math.round((Date.parse(t) - Date.parse(f)) / 864e5) + 1 : undefined);
  const [text, setText] = useState('');
  const [people, setPeople] = useState(list?.people ?? 1);
  const [days, setDays] = useState<number | undefined>(span(list?.from ?? draft?.from, list?.to ?? draft?.to) ?? 7);
  const [budget, setBudget] = useState<(typeof BUDGETS)[number][0] | null>(null);
  const [diet, setDiet] = useState<string[]>(() => DIETS.filter((d) => (profile?.dietPrefs ?? []).map((x) => x.toLowerCase()).includes(d.toLowerCase()) || profile?.diet?.toLowerCase() === d.toLowerCase()));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ msg: string; plus?: boolean } | null>(null);
  const [res, setRes] = useState<(GroceryAiResult & { allergens?: string[] }) | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [name, setName] = useState(draft?.name ?? '');

  const ask = async () => {
    setBusy(true); setErr(null); haptic();
    try {
      const r = await fetch('/api/plan', {
        method: 'POST', headers: await aiHeaders(), signal: AbortSignal.timeout(90_000),
        body: JSON.stringify({ context, grocery: { request: text.trim(), people, days, budget: budget ?? undefined, diet, current: list?.items.map((x) => x.name) } }),
      });
      const isJson = r.headers.get('content-type')?.includes('application/json');
      if (!isJson || r.status === 404 || r.status === 501) throw Object.assign(new Error('AI suggestions aren’t switched on yet.'), { off: true });
      const data = (await r.json()) as GroceryAiResult & { error?: string; allergens?: string[] };
      if (r.status === 401) throw new Error('Sign in to use AI suggestions.');
      if (r.status === 402) throw Object.assign(new Error(data.error || 'AI suggestions come with Plus.'), { plus: true });
      if (!r.ok) throw new Error(data.error || 'Couldn’t get suggestions. Try again.');
      setRes(data);
      setRows(data.items.map((x, key) => ({ ...x, on: true, key })));
      if (!name) setName(data.title);
    } catch (e) {
      setErr({ msg: (e as Error).name === 'TimeoutError' ? 'That took too long. Try again.' : (e as Error).message, plus: !!(e as { plus?: boolean }).plus });
    } finally { setBusy(false); }
  };

  const edit = (key: number, p: Partial<Row>) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...p } : r)));
  const picked = rows.filter((r) => r.on && r.name.trim());
  const shelves = useMemo(() => AISLE_ORDER.map((a) => ({ a, rows: rows.filter((r) => r.shelf === a) })).filter((g) => g.rows.length), [rows]);
  const fresh = rows.filter((r) => !r.onList);

  const apply = () => {
    const st = useStore.getState();
    const toItem = (r: Row): GroceryItem => makeItem(r.name, r.qty, r.unit as GroceryUnit, { aisle: r.shelf as Aisle, manual: true, via: 'ai', ...(r.why && { note: r.why }) });
    if (list) {
      // Your own items keep their amounts; only the shelf you accepted changes. New suggestions are added.
      const moved = new Map(picked.filter((r) => r.onList).map((r) => [r.name.toLowerCase(), r.shelf as Aisle]));
      const items = list.items.map((x) => (moved.has(x.name.toLowerCase()) ? { ...x, aisle: moved.get(x.name.toLowerCase())! } : x));
      const add = picked.filter((r) => !r.onList).map(toItem);
      save({ ...list, items: applyPantry(mergeItems(items, add), st.pantry) });
      toast(add.length ? `List organised · ${add.length} item${add.length === 1 ? '' : 's'} added` : 'List organised');
      onDone(list.id);
      return;
    }
    const l = newList(name.trim() || 'My grocery list', 'ai', applyPantry(mergeItems([], picked.map(toItem)), st.pantry), {
      ...(draft?.period && { period: draft.period }), ...(draft?.from && { from: draft.from, to: draft.to }), people, ...(days && { days }), madeFrom: res?.meals.length ? res.meals : undefined,
    });
    save(l); haptic([10, 30, 10]); toast('Shopping list saved');
    onDone(l.id);
  };

  return (
    <div className="mx-auto max-w-lg animate-fade-up px-5 pb-32" data-testid="ai-list">
      <header className="pt-safe flex items-center gap-3 pb-3">
        <button onClick={res ? () => setRes(null) : onBack} className="grid h-11 w-11 place-items-center rounded-full bg-surface" aria-label="Back"><ArrowLeft size={20} /></button>
        <div className="min-w-0 flex-1">
          <h1 className="text-[22px] font-extrabold leading-tight tracking-tight">{organise ? 'Organise with AI' : 'Create with AI'} <span className="ml-1 rounded-full bg-raised px-2 py-0.5 align-middle text-[12px] font-semibold text-silver">Optional</span></h1>
          <p className="truncate text-[13px] text-silver">{organise ? list!.name : draft?.name || 'New list'}{draft?.from && draft.to ? ` · ${periodText(draft)}` : ''}</p>
        </div>
      </header>

      {!res ? (
        <>
          <p className="rounded-2xl bg-raised px-4 py-3 text-[13px] text-silver">AI is optional. It only suggests: you see every item first and choose what goes on your list. You can always make and change lists yourself.</p>
          <label className="mt-4 block text-[15px] font-semibold" htmlFor="ai-ask">{organise ? 'Anything it should know? (optional)' : 'Describe what you need'}</label>
          <textarea id="ai-ask" value={text} onChange={(e) => setText(e.target.value)} rows={4} maxLength={600} placeholder={organise ? 'e.g. I’m cooking a curry and pasta this week' : 'e.g. Easy high-protein dinners for two for a week, no pork, lots of vegetables'} className="field mt-2 !h-auto py-3 text-[15px]" data-testid="ai-text" />
          {!organise && <div className="mt-2 flex flex-wrap gap-2">{IDEAS.map((i) => <button key={i} onClick={() => setText(i)} className="chip !h-9 text-[13px]">{i}</button>)}</div>}

          <div className="card mt-4 divide-y divide-line px-4">
            <div className="flex items-center gap-3 py-3">
              <span className="flex-1 text-[15px] font-semibold">Household</span>
              <span className="flex items-center rounded-full bg-raised">
                <button onClick={() => setPeople((p) => Math.max(1, p - 1))} className="grid h-9 w-9 place-items-center" aria-label="Fewer people"><Minus size={15} /></button>
                <span className="num w-20 text-center text-[14px] font-semibold" data-testid="ai-people">{people} {people === 1 ? 'person' : 'people'}</span>
                <button onClick={() => setPeople((p) => Math.min(12, p + 1))} className="grid h-9 w-9 place-items-center" aria-label="More people"><Plus size={15} /></button>
              </span>
            </div>
            <div className="flex items-center gap-3 py-3">
              <span className="flex-1 text-[15px] font-semibold">For how many days</span>
              <span className="flex items-center rounded-full bg-raised">
                <button onClick={() => setDays((d) => Math.max(1, (d ?? 7) - 1))} className="grid h-9 w-9 place-items-center" aria-label="Fewer days"><Minus size={15} /></button>
                <span className="num w-20 text-center text-[14px] font-semibold">{days ?? 7} day{days === 1 ? '' : 's'}</span>
                <button onClick={() => setDays((d) => Math.min(31, (d ?? 7) + 1))} className="grid h-9 w-9 place-items-center" aria-label="More days"><Plus size={15} /></button>
              </span>
            </div>
            <div className="py-3">
              <p className="text-[15px] font-semibold">Budget <span className="font-normal text-dim">(optional)</span></p>
              <div className="mt-2 flex flex-wrap gap-2">{BUDGETS.map(([k, l]) => <button key={k} onClick={() => setBudget(budget === k ? null : k)} aria-pressed={budget === k} className={cx('chip !h-9 text-[13px]', budget === k && 'chip-on')} data-testid={`ai-budget-${k}`}>{l}</button>)}</div>
              <p className="mt-1.5 text-[12px] text-dim">Tight leans on cheaper everyday staples. No prices are shown.</p>
            </div>
            <div className="py-3">
              <p className="text-[15px] font-semibold">Diet for this list</p>
              <div className="mt-2 flex flex-wrap gap-2">{DIETS.map((d) => <button key={d} onClick={() => setDiet((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]))} aria-pressed={diet.includes(d)} className={cx('chip !h-9 text-[13px]', diet.includes(d) && 'chip-on')}>{d}</button>)}</div>
              {(profile?.avoid ?? []).length > 0 && <p className="mt-2 text-[12px] text-silver">Always left out: {(profile?.avoid ?? []).join(', ')}. <Link to="/profile?edit=1" className="font-semibold text-accent">Change</Link></p>}
            </div>
          </div>

          {err && (
            <div className="mt-4 rounded-2xl bg-raised p-4" data-testid="ai-error">
              <p className="text-[14px] font-semibold">{err.msg}</p>
              <p className="mt-1 text-[13px] text-silver">{err.plus ? 'Every other way to make a list is free: add items yourself, use your Week Plan, or “Help me plan my shopping”.' : 'You can still make the list yourself.'}</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {err.plus && <Link to="/premium" className="btn-primary !h-10 !px-4 text-[14px]">Explore Plus</Link>}
                <button onClick={onBack} className="btn-ghost !h-10 !px-4 text-[14px]">Make it myself</button>
              </div>
            </div>
          )}
          <button disabled={busy || (!organise && !text.trim())} onClick={ask} className="btn-primary mt-5 w-full" data-testid="ai-suggest">
            {busy ? <><Loader2 size={18} className="animate-spin" /> Thinking…</> : organise ? 'Organise my list' : 'Suggest a list'}
          </button>
          <button onClick={onBack} className="mt-2 w-full py-2 text-center text-[14px] font-semibold text-silver">No thanks, I’ll do it myself</button>
        </>
      ) : (
        <div data-testid="ai-preview">
          {!organise && (
            <label className="block text-[14px] font-semibold">List name
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} className="field mt-1.5" data-testid="ai-name" />
            </label>
          )}
          <p className="mt-3 text-[13px] text-silver">Review the suggestions. Untick anything you don’t want, and change names or amounts. Nothing is added until you save.</p>
          {res.meals.length > 0 && <p className="mt-2 text-[13px]"><b>Meals:</b> <span className="text-silver">{res.meals.join(', ')}</span></p>}
          {!!res.allergens?.length && <p className="mt-2 flex items-start gap-2 rounded-2xl bg-warn/10 px-3 py-2 text-[13px] text-warn"><TriangleAlert size={15} className="mt-0.5 shrink-0" />Contains {res.allergens.join(', ')}, which you avoid. Check those items.</p>}
          <div className="mt-3 flex gap-2">
            <button onClick={() => setRows((r) => r.map((x) => ({ ...x, on: true })))} className="chip !h-9 text-[13px]" data-testid="ai-accept-all"><Check size={14} /> Accept all</button>
            <button onClick={() => setRows((r) => r.map((x) => ({ ...x, on: false })))} className="chip !h-9 text-[13px]" data-testid="ai-reject-all"><X size={14} /> Reject all</button>
            <button onClick={() => setRes(null)} className="chip !h-9 text-[13px]"><RotateCcw size={14} /> Ask again</button>
          </div>
          {organise && <p className="mt-3 text-[13px] text-silver">{rows.length - fresh.length} of your items sorted into shelves{fresh.length ? ` · ${fresh.length} suggested additions (marked New)` : ''}.</p>}
          {shelves.map(({ a, rows: rs }) => (
            <section key={a} className="card mt-3 px-3 py-1">
              <p className="py-2 text-[14px] font-bold">{a}</p>
              <ul className="divide-y divide-line">
                {rs.map((r) => (
                  <li key={r.key} className={cx('py-2.5', !r.on && 'opacity-50')} data-testid="ai-row">
                    <div className="flex items-center gap-2">
                      <button onClick={() => edit(r.key, { on: !r.on })} role="checkbox" aria-checked={r.on} aria-label={`Keep ${r.name}`} className={cx('grid h-6 w-6 shrink-0 place-items-center rounded-md border-2', r.on ? 'border-accent bg-accent text-black' : 'border-line')} data-testid="ai-keep">{r.on && <Check size={14} strokeWidth={3} />}</button>
                      <input value={r.name} disabled={organise && r.onList} onChange={(e) => edit(r.key, { name: e.target.value })} className="min-w-0 flex-1 bg-transparent text-[15px] font-semibold outline-none" aria-label="Item name" />
                      {organise && !r.onList && <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent">New</span>}
                    </div>
                    <div className="mt-1.5 flex items-center gap-2 pl-8">
                      {!(organise && r.onList) && <>
                        <input inputMode="decimal" value={r.qty} onChange={(e) => edit(r.key, { qty: Number(e.target.value.replace(/[^\d.]/g, '')) || 0 })} className="field !h-8 !w-16 !py-0 text-center text-[13px]" aria-label={`Amount of ${r.name}`} />
                        <select value={r.unit} onChange={(e) => edit(r.key, { unit: e.target.value as GroceryAiItem['unit'] })} className="field !h-8 !w-auto !px-2 !py-0 text-[13px]" aria-label={`Unit for ${r.name}`}>{UNITS.map((u) => <option key={u} value={u}>{UNIT_LABEL[u]}</option>)}</select>
                      </>}
                      <select value={r.shelf} onChange={(e) => edit(r.key, { shelf: e.target.value as GroceryAiItem['shelf'] })} className="field !h-8 !w-auto min-w-0 !px-2 !py-0 text-[12px]" aria-label={`Shelf for ${r.name}`}>{AISLE_ORDER.map((s) => <option key={s} value={s}>{s}</option>)}</select>
                    </div>
                    {r.why && <p className="mt-1 pl-8 text-[12px] text-dim">{r.why}</p>}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {res.notes.length > 0 && <ul className="mt-3 space-y-1 text-[13px] text-silver">{res.notes.map((n) => <li key={n}>• {n}</li>)}</ul>}
          <div className="fixed inset-x-0 bottom-0 z-30 mx-auto max-w-lg px-5 pb-[calc(env(safe-area-inset-bottom)+14px)] pt-3" style={{ background: 'linear-gradient(to top, var(--bg) 70%, transparent)' }}>
            <button disabled={!picked.length} onClick={apply} className="btn-primary w-full" data-testid="ai-save">{organise ? `Apply to my list (${picked.length})` : picked.length ? `Save list with ${picked.length} item${picked.length === 1 ? '' : 's'}` : 'Tick items to keep'}</button>
          </div>
        </div>
      )}
    </div>
  );
}
