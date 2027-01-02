import { energyNum, energyUnit, energy } from '@/lib/show';
import { typed } from '@/lib/typed';
import { useMemo, useState } from 'react';
import { Calculator, ChevronDown, PenLine, Plus, ScanText, Search, Trash2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { NUTRIENTS } from '@/lib/nutrients';
import { splitName } from '@/lib/foods';
import { searchInOrder } from '@/lib/searchOrder';
import { recipePer100 } from '@/lib/recipeMath';
import type { RecipeDef } from '@/lib/types';
import { useStore } from '@/store/useStore';
import type { CustomFood, Food, Per100, PrepState } from '@/lib/types';
import { Segmented, Sheet, cx, fmt } from './ui';
import { GROUP_NAMES, groupOf, startMeasure, suggestedUnits } from '@/lib/units';
import { IngredientAmount } from './IngredientAmount';
import { foodById as dbFood } from '@/lib/foods';
import { haptic, toast } from './fx';

const MAIN: [keyof Per100, string, string][] = [
  ['kcal', 'Calories', 'kcal'], ['protein', 'Protein', 'g'], ['carbs', 'Carbohydrates', 'g'], ['fat', 'Fat', 'g'],
  ['fiber', 'Fibre', 'g'], ['sugar', 'Sugar', 'g'], ['sodium', 'Sodium', 'mg'],
];
/** Every other nutrient a label may list; tucked under "Add more nutrients". */
const MORE: [keyof Per100, string, string][] = (Object.keys(NUTRIENTS) as (keyof typeof NUTRIENTS)[])
  .filter((k) => !MAIN.some(([m]) => m === k))
  .map((k) => [k as keyof Per100, NUTRIENTS[k].label, NUTRIENTS[k].unit]);
const FIELDS = [...MAIN, ...MORE];

type Basis = '100' | '100ml' | 'serving' | 'portion';
const BASES: { value: Basis; label: string }[] = [
  { value: '100', label: 'Per 100 g' }, { value: '100ml', label: 'Per 100 ml' }, { value: 'serving', label: 'Per serving' }, { value: 'portion', label: 'Per portion' },
];
type How = 'numbers' | 'ingredients' | 'label';
const HOWS: { value: How; title: string; text: string; Icon: typeof PenLine }[] = [
  { value: 'numbers', title: 'I’ll enter the nutrients myself', text: 'I already know the calories and nutritional values.', Icon: PenLine },
  { value: 'ingredients', title: 'Calculate nutrition for me', text: 'I’ll add the ingredients and amounts, and Nutivili works out the nutrition.', Icon: Calculator },
  { value: 'label', title: 'Scan a nutrition label', text: 'Take a picture of the product’s label, then check the numbers before saving.', Icon: ScanText },
];

/**
 * Add your own food, or your own corrected version of one: the numbers from a pack label
 * (per serving or per 100 g) or from anywhere you trust. Saved to My foods; nothing else changes.
 */
export function CreateFood({ open, onClose, from, onSaved, initialName, onQuick, barcode }: { /** The pack's barcode, kept with the food so scanning it again finds it. */ barcode?: string; open: boolean; onClose: () => void; from?: Food | null; onSaved?: (f: Food) => void; initialName?: string; /** Manual entry without saving a food: just the calories and macros. */ onQuick?: () => void }) {
  const nav = useNavigate();
  const [step, setStep] = useState<'choose' | How>('choose');
  const [how, setHow] = useState<How>('numbers');
  const [name, setName] = useState('');
  const [basis, setBasis] = useState<Basis>('100');
  const [lastOpen, setLastOpen] = useState(false);
  // Every time the sheet opens it starts from the choice, with the name it was opened with.
  if (open !== lastOpen) { setLastOpen(open); if (open) { setStep('choose'); setName(initialName ?? ''); } }
  const upsert = useStore((s) => s.upsertCustomFood);
  const done = (f?: Food) => {
    onClose();
    if (f) onSaved?.(barcode ? upsert({ ...(f as CustomFood), ref: barcode }) : f);
  };
  function go() {
    haptic();
    if (how === 'label') { onClose(); nav(`/snap?mode=label${barcode ? `&barcode=${barcode}` : ''}`); return; }
    setStep(how);
  }
  const editing = !!from;
  return (
    <Sheet open={open} onClose={onClose} title={from ? 'Your own version' : onQuick ? 'Manual entry' : 'Create your own food'}>
      {open && !editing && step === 'choose' && (
        <div className="space-y-3 pb-2" data-testid="create-choose">
          <p className="text-[14px] text-silver">Add a food to your personal food library. You can log it, use it in recipes and meal plans, and edit it any time.</p>
          <label className="block"><span className="label">Food name</span>
            <input className="field" placeholder="e.g. Homemade chicken sandwich" value={name} onChange={(e) => setName(e.target.value)} aria-label="Food name" maxLength={80} />
          </label>
          <p className="pt-1 text-[17px] font-bold">How would you like to add its nutrition?</p>
          <div className="space-y-2" role="radiogroup" aria-label="How would you like to add its nutrition?">
            {HOWS.map(({ value, title, text, Icon }) => (
              <button key={value} type="button" role="radio" aria-checked={how === value} data-testid={`create-how-${value}`} onClick={() => { haptic(); setHow(value); }}
                className={cx('flex w-full items-start gap-3 rounded-2xl border px-3.5 py-3 text-left transition', how === value ? 'border-accent bg-accent/10' : 'border-line bg-raised')}>
                <span className={cx('mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-full', how === value ? 'bg-primary text-on-primary' : 'bg-surface text-silver')}><Icon size={18} /></span>
                <span className="min-w-0 flex-1"><span className="block text-[15px] font-semibold">{title}</span><span className="mt-0.5 block text-[13px] leading-snug text-silver">{text}</span></span>
              </button>
            ))}
          </div>
          {how === 'numbers' && (
            <div><p className="label">The numbers I have are</p>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="The numbers are">
                {BASES.map((b) => <button key={b.value} type="button" onClick={() => setBasis(b.value)} className={cx('chip !h-9 !px-3.5 text-[13px]', basis === b.value && 'chip-on')}>{b.label}</button>)}
              </div>
            </div>
          )}
          {onQuick && <button type="button" onClick={onQuick} className="w-full rounded-2xl bg-raised px-3.5 py-3 text-left text-[14px]" data-testid="create-quick"><span className="font-semibold">Only know the calories?</span> <span className="text-silver">Log calories and macros without saving a food.</span></button>}
          <button disabled={how !== 'label' && name.trim().length < 2} onClick={go} className="btn-primary w-full" data-testid="create-continue">{how !== 'label' && name.trim().length < 2 ? 'Give it a name first' : how === 'label' ? 'Open the label scanner' : 'Continue'}</button>
        </div>
      )}
      {open && !editing && step !== 'choose' && (
        <button onClick={() => setStep('choose')} className="mb-2 text-[13px] font-semibold text-accent" data-testid="create-back">← Change how to add nutrition</button>
      )}
      {open && (editing || step === 'numbers') && <Form from={from ?? undefined} initialName={name} initialBasis={basis} onDone={done} />}
      {open && !editing && step === 'ingredients' && <FromIngredients initialName={name} onDone={done} />}
    </Sheet>
  );
}

/**
 * Make a food from what's in it (a side, a sauce, a homemade snack): pick each ingredient from
 * the database with its amount. Nutivili adds them up; nothing is estimated.
 */
function FromIngredients({ initialName, onDone }: { initialName?: string; onDone: (f?: Food) => void }) {
  const upsert = useStore((s) => s.upsertCustomFood);
  const custom = useStore((s) => s.customFoods);
  const [name, setName] = useState(initialName ?? '');
  const [q, setQ] = useState('');
  const [items, setItems] = useState<RecipeDef['ingredients']>([]);
  const [cooked, setCooked] = useState('');
  const [servings, setServings] = useState(1);
  const foodById = (id: string): Food | undefined => custom.find((c) => c.id === id) ?? dbFood(id);
  const results = useMemo(() => (q.trim().length >= 2 ? searchInOrder(q, { limit: 6, custom: custom.filter((c) => !c.archived) }) : []), [q, custom]);
  const total = items.reduce((t, i) => t + i.grams, 0);
  const weight = Number(cooked) > 0 ? Number(cooked) : total;
  const per100 = items.length ? recipePer100(items, weight) : null;
  const ok = name.trim().length >= 2 && items.length > 0 && total > 0;
  function save() {
    if (!ok || !per100) return;
    const food = upsert({
      name: name.trim().slice(0, 80), category: 'My foods', state: 'na', per100,
      portions: servings > 1 ? [{ label: '1 serving', grams: Math.round(weight / servings) }, { label: `All of it (${servings} servings)`, grams: Math.round(weight) }] : [{ label: '1 serving (all of it)', grams: Math.round(weight) }],
      sourceNote: `Your recipe: ${items.map((i) => `${i.name} ${Math.round(i.grams)} g`).join(', ')}`.slice(0, 300),
      recipe: { ingredients: items, cookedGrams: Math.round(weight), servings },
    });
    haptic();
    toast(`Saved to My foods: ${food.name} — tap it to log it`);
    onDone(food);
  }
  return (
    <div className="space-y-3 pb-2">
      <input className="field" placeholder="Name, e.g. Mum’s coleslaw or Pepper sauce" value={name} onChange={(e) => setName(e.target.value)} aria-label="Food name" maxLength={80} />
      {items.length > 0 && (
        <div className="card divide-y divide-line p-1.5">
          {items.map((it, i) => (
            <div key={it.foodId + i} className="px-2 py-2">
              <div className="flex items-center gap-2">
                <span className="min-w-0 flex-1 text-[15px] font-semibold leading-snug">{it.name}</span>
                <button onClick={() => setItems((cur) => cur.filter((_, k) => k !== i))} className="grid h-9 w-9 place-items-center rounded-full text-silver" aria-label={`Remove ${it.name}`}><Trash2 size={17} /></button>
              </div>
              <IngredientAmount item={it} food={foodById(it.foodId)} onChange={(v) => setItems((cur) => cur.map((x, k) => (k === i ? { ...x, ...v } : x)))} />
            </div>
          ))}
        </div>
      )}
      <div className="relative">
        <Search size={18} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-silver" />
        <input className="field !pl-11" placeholder="+ Add an ingredient" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search ingredients" />
      </div>
      {results.length > 0 && (
        <div className="card p-1.5">
          {results.map((f) => (
            <button key={f.id} onClick={() => { haptic(); const st = startMeasure(f); setItems((cur) => [...cur, { foodId: f.id, name: splitName(f.name).title, grams: st.grams, per100: f.per100, unit: st.unit, qty: st.qty }]); setQ(''); }} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left active:bg-raised">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent/10 text-accent"><Plus size={16} /></span>
              <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">{splitName(f.name).title}</span>
            </button>
          ))}
        </div>
      )}
      {items.length > 1 && (
        <label className="flex items-center justify-between gap-2 text-sm"><span className="font-semibold">Weight after cooking <span className="font-normal text-silver">(optional)</span></span><span className="relative"><input inputMode="decimal" className="field !h-10 !w-28 pr-8 text-right" placeholder={String(Math.round(total))} value={cooked} onChange={(e) => setCooked(typed(e.target.value).slice(0, 7))} aria-label="Weight after cooking" /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-silver">g</span></span></label>
      )}
      {items.length > 0 && (
        <div className="flex items-center justify-between gap-2 text-sm"><span className="font-semibold">Number of servings</span>
          <span className="flex items-center gap-2">
            <button type="button" onClick={() => setServings((x) => Math.max(1, x - 1))} className="grid h-9 w-9 place-items-center rounded-full bg-raised text-lg font-bold" aria-label="Fewer servings">−</button>
            <span className="num w-8 text-center text-[17px] font-bold" data-testid="servings-count">{servings}</span>
            <button type="button" onClick={() => setServings((x) => Math.min(50, x + 1))} className="grid h-9 w-9 place-items-center rounded-full bg-raised text-lg font-bold" aria-label="More servings">+</button>
          </span>
        </div>
      )}
      {per100 && servings > 1 && (
        <p className="num rounded-2xl bg-accent/10 px-3 py-2 text-[13px]" data-testid="per-serving">1 serving ({fmt(weight / servings)} g): <b>{per100.kcal != null ? fmt(energyNum((per100.kcal * weight) / 100 / servings)) : '–'} {energyUnit()}</b> · Protein {fmt((per100.protein * weight) / 100 / servings, 1)} g · Carbs {per100.carbs != null ? fmt((per100.carbs * weight) / 100 / servings, 1) : '–'} g · Fat {per100.fat != null ? fmt((per100.fat * weight) / 100 / servings, 1) : '–'} g</p>
      )}
      {per100 && (
        <p className="num rounded-2xl bg-raised px-3 py-2 text-[13px]">All of it ({fmt(weight)} g): <b>{per100.kcal != null ? fmt(energyNum((per100.kcal * weight) / 100)) : '–'} {energyUnit()}</b> · {fmt((per100.protein * weight) / 100, 1)}g protein · {per100.carbs != null ? fmt((per100.carbs * weight) / 100, 1) : '–'}g carbs · {per100.fat != null ? fmt((per100.fat * weight) / 100, 1) : '–'}g fat</p>
      )}
      <button disabled={!ok} onClick={save} className="btn-primary w-full">Save to My foods</button>
    </div>
  );
}

function Form({ from, onDone, initialName, initialBasis }: { from?: Food; onDone: (f?: Food) => void; initialName?: string; initialBasis?: Basis }) {
  const upsert = useStore((s) => s.upsertCustomFood);
  const firstServing = from?.portions?.[0];
  const mine = from?.source === 'custom' ? (from as CustomFood) : undefined;
  const [name, setName] = useState(mine ? from!.name : from ? `${from.name} (my version)` : initialName ?? '');
  const [state, setState] = useState<PrepState>(from?.state ?? 'na');
  const [basis, setBasis] = useState<Basis>(from ? '100' : initialBasis ?? '100');
  const [servingLabel, setServingLabel] = useState(firstServing?.label ?? (initialBasis === 'portion' ? '1 portion' : '1 serving'));
  const [more, setMore] = useState(() => !!from && MORE.some(([k]) => from.per100[k] != null));
  const perUnit = basis === 'serving' || basis === 'portion';
  const word = basis === 'portion' ? 'portion' : 'serving';
  const [servingGrams, setServingGrams] = useState(firstServing ? String(firstServing.grams) : '');
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(FIELDS.map(([k]) => [k, from?.per100[k] != null ? String(Math.round((from.per100[k] as number) * 10) / 10) : ''])));
  const n = (s: string) => (s.trim() === '' ? null : Number(s.replace(',', '.')));
  const sg = n(servingGrams);
  // Per 100 ml is stored like per 100 g (1 ml counted as 1 g, as for water-like drinks).
  const factor = !perUnit ? 1 : sg && sg > 0 ? 100 / sg : null;
  const per100 = Object.fromEntries(FIELDS.map(([k]) => { const x = n(v[k]); return [k, x == null || factor == null ? null : Math.round(x * factor * 100) / 100]; })) as unknown as Per100;
  const errors: string[] = [];
  if (name.trim().length < 2) errors.push('Give it a name.');
  if (perUnit && !(sg && sg > 0 && sg <= 3000)) errors.push(`Enter how many grams one ${word} weighs (on the pack, e.g. “per 30 g”).`);
  if (per100.protein == null) errors.push('Protein is needed (0 is fine).');
  // Missing calories are allowed: the food is saved as incomplete and totals say so, never as zero.
  const incomplete = per100.kcal == null || per100.carbs == null || per100.fat == null;
  for (const [k, label] of FIELDS) { const x = per100[k] as number | null; if (x != null && (Number.isNaN(x) || x < 0)) errors.push(`${label} must be a number.`); }
  if ((per100.kcal ?? 0) > 902) errors.push('Those calories are more than any food has per 100 g — check the serving size.');
  const mass = (per100.protein ?? 0) + (per100.carbs ?? 0) + (per100.fat ?? 0);
  if (mass > 100.5) errors.push(`Protein + carbs + fat come to ${fmt(mass, 1)} g per 100 g, which isn’t possible — check the numbers.`);

  function save() {
    if (errors.length) return;
    const portions = sg && sg > 0 ? [{ label: servingLabel.trim() || `1 ${word}`, grams: Math.round(sg * 10) / 10 }] : basis === '100ml' ? [{ label: '100 ml', grams: 100 }] : (from?.portions ?? []);
    const food = upsert({
      ...(mine ? { id: mine.id } : {}),
      name: name.trim().slice(0, 80), category: 'My foods', state, per100: { ...per100, protein: per100.protein ?? 0 }, portions,
      sourceNote: mine ? mine.sourceNote : from ? `Your corrected version of “${from.name}”` : perUnit ? `Your numbers, per ${servingLabel} (${sg} g)` : basis === '100ml' ? 'Your numbers, per 100 ml (1 ml counted as 1 g)' : 'Your numbers, per 100 g',
    });
    haptic();
    toast(`Saved to My foods: ${food.name} — tap it to log it`);
    onDone(food);
  }

  return (
    <div className="space-y-3 pb-2">
      <input className="field" placeholder="Name, e.g. Mum’s lasagne or Brand protein bar" value={name} onChange={(e) => setName(e.target.value)} aria-label="Food name" maxLength={80} />
      <div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold">Weighed</span><Segmented<PrepState> value={state} onChange={setState} options={[{ value: 'na', label: 'As is' }, { value: 'raw', label: 'Raw' }, { value: 'cooked', label: 'Cooked' }]} /></div>
      <div><span className="text-sm font-semibold">Numbers are</span>
        <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Numbers are">
          {BASES.map((b) => <button key={b.value} type="button" data-testid={`basis-${b.value}`} onClick={() => { setBasis(b.value); if (b.value === 'portion' && servingLabel === '1 serving') setServingLabel('1 portion'); if (b.value === 'serving' && servingLabel === '1 portion') setServingLabel('1 serving'); }} className={cx('chip !h-9 !px-3.5 text-[13px]', basis === b.value && 'chip-on')}>{b.label}</button>)}
        </div>
      </div>
      <div className="grid grid-cols-[1fr_7rem] gap-2">
        <input className="field" value={servingLabel} onChange={(e) => setServingLabel(e.target.value)} aria-label="Serving name" placeholder="1 bar, 1 cup, 1 piece…" />
        <div className="relative"><input className="field pr-8" inputMode="decimal" value={servingGrams} onChange={(e) => setServingGrams(e.target.value)} aria-label="Serving size in grams" placeholder={perUnit ? 'grams' : 'optional'} /><span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-silver">g</span></div>
      </div>
      {name.trim().length >= 2 && (
        <div className="-mt-1 flex flex-wrap items-center gap-1.5" role="group" aria-label="Suggested serving units">
          <span className="text-[13px] text-silver">{GROUP_NAMES[groupOf({ name, category: '', source: 'custom' })]} · measured in:</span>
          {suggestedUnits(name).filter((u) => u !== 'g').map((u) => <button key={u} type="button" onClick={() => setServingLabel(`1 ${u}`)} className={cx('chip !h-8 !px-3 text-[13px]', servingLabel === `1 ${u}` && 'chip-on')}>{u}</button>)}
          <span className="text-[13px] text-dim">then enter how many grams one weighs</span>
        </div>
      )}
      <p className="text-[14px] font-bold">Nutrition {basis === '100' ? 'per 100 g' : basis === '100ml' ? 'per 100 ml' : `per ${servingLabel.trim() || `1 ${word}`}`}</p>
      <div className="grid grid-cols-2 gap-2">
        {(more ? FIELDS : MAIN).map(([k, label, unit]) => (
          <label key={k} className="rounded-2xl bg-raised px-3 py-2">
            <span className="block text-xs font-semibold text-silver">{label} ({unit}){k === 'protein' ? '' : ' · optional'}</span>
            <input inputMode="decimal" aria-label={label} className="num mt-0.5 w-full bg-transparent text-[17px] font-bold outline-none" placeholder="—" value={v[k]} onChange={(e) => setV((x) => ({ ...x, [k]: e.target.value.replace(/[^\d.,]/g, '') }))} />
          </label>
        ))}
      </div>
      {!more && <button type="button" onClick={() => setMore(true)} className="flex items-center gap-1 text-[14px] font-semibold text-accent" data-testid="more-nutrients"><ChevronDown size={16} /> Add more nutrients (saturated fat, vitamins, minerals…)</button>}
      <p className="text-xs text-dim">Empty boxes stay “unknown”, not zero. {perUnit ? `We work out per 100 g from your ${word} size.` : basis === '100ml' ? 'For drinks, 1 ml is counted as 1 g.' : ''}</p>
      {errors.length > 0 && name && <p className="text-sm text-danger">{errors[0]}</p>}
      {!errors.length && incomplete && name && <p className="rounded-2xl bg-warn/15 px-3 py-2 text-[13px]">Some values are missing. You can still save it; it’s marked as incomplete and totals show the gap instead of counting it as zero.</p>}
      {mine?.changes?.length ? (
        <details className="rounded-2xl bg-raised px-4 py-3 text-[13px] text-silver">
          <summary className="cursor-pointer font-semibold text-ink">Earlier values ({mine.changes.length})</summary>
          <ul className="mt-2 space-y-1">
            {mine.changes.map((c) => <li key={c.at} className="num">{new Date(c.at).toLocaleDateString()}: {c.per100.kcal == null ? '–' : energy(c.per100.kcal)} · {c.per100.protein ?? '–'}g protein · {c.per100.carbs ?? '–'}g carbs · {c.per100.fat ?? '–'}g fat per 100 g</li>)}
          </ul>
        </details>
      ) : null}
      <button disabled={errors.length > 0} onClick={save} className="btn-primary w-full">Save to My foods</button>
    </div>
  );
}
