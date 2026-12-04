import { useMemo, useState } from 'react';
import { Check, ShieldCheck, TriangleAlert, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '@/store/useStore';
import { allergensInAll, avoidSet, foodAllergens, foodTraces } from '@/lib/allergens';
import { cx } from './ui';

/** The person's avoid list (allergies plus what their diet preferences imply). */
export function useAvoid(): string[] {
  const avoid = useStore((s) => s.profile?.avoid);
  const prefs = useStore((s) => s.profile?.dietPrefs);
  return useMemo(() => avoidSet({ avoid, dietPrefs: prefs }), [avoid, prefs]);
}

type Named = Parameters<typeof foodAllergens>[0];

export function useAllergens(food: Named | null | undefined): string[] {
  const avoid = useAvoid();
  return useMemo(() => (food ? foodAllergens(food, avoid) : []), [food, avoid]);
}

/** Warning on a food's detail sheet. Never blocks logging — people know their own needs. */
export function AllergyBanner({ food, className }: { food: Named; className?: string }) {
  const hits = useAllergens(food);
  const avoid = useAvoid();
  const traces = useMemo(() => foodTraces(food, avoid), [food, avoid]);
  if (!hits.length && traces.length) return (
    <div role="alert" className={cx('flex items-start gap-3 rounded-[20px] bg-warn/15 px-4 py-3', className)} data-testid="allergy-traces">
      <TriangleAlert size={18} className="mt-0.5 shrink-0 text-warn" />
      <p className="text-[14px] font-semibold leading-snug">
        The label says it may contain traces of {traces.join(', ').toLowerCase()} (cross-contact).
        <span className="block font-normal text-silver">Not an ingredient, but not guaranteed free of it. Skip it if even traces affect you.</span>
      </p>
    </div>
  );
  if (!hits.length) return null;
  return (
    <div role="alert" className={cx('flex items-start gap-3 rounded-[20px] bg-danger/10 px-4 py-3 text-danger', className)}>
      <TriangleAlert size={18} className="mt-0.5 shrink-0" />
      <p className="text-[14px] font-semibold leading-snug">
        May contain {hits.join(', ').toLowerCase()} — on your avoid list.
        <span className="block font-normal opacity-90">Based on the name and recipe. Always check the label or ask how it was made.</span>
      </p>
    </div>
  );
}

/** Small tag for lists (search results, scan matches). */
export function AllergyTag({ food }: { food: Named }) {
  const hits = useAllergens(food);
  if (!hits.length) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-danger/10 px-2 py-0.5 text-[12px] font-semibold text-danger" title={`May contain ${hits.join(', ')}`}>
      <TriangleAlert size={12} /> {hits[0]}{hits.length > 1 ? ` +${hits.length - 1}` : ''}
    </span>
  );
}

/** Warning for AI-made recipes and plans, checked against every ingredient name. */
export function AllergyTextBanner({ texts, what, className }: { texts: string[]; what: string; className?: string }) {
  const avoid = useAvoid();
  const hits = useMemo(() => allergensInAll(texts, avoid), [texts, avoid]);
  if (!hits.length) return null;
  return (
    <div role="alert" className={cx('flex items-start gap-3 rounded-[20px] bg-danger/10 px-4 py-3 text-danger', className)}>
      <TriangleAlert size={18} className="mt-0.5 shrink-0" />
      <p className="text-[14px] font-semibold leading-snug">
        This {what} may contain {hits.join(', ').toLowerCase()}, which is on your avoid list.
        <span className="block font-normal opacity-90">Swap those ingredients or ask for a new one.</span>
      </p>
    </div>
  );
}

/** Type your own allergy or food to avoid (anything not in the chips), shown as removable chips. */
export function CustomAvoid({ avoid, setAvoid, known }: { avoid: string[]; setAvoid: (f: (cur: string[]) => string[]) => void; known: string[] }) {
  const [text, setText] = useState('');
  const custom = avoid.filter((a) => !known.includes(a));
  const add = () => {
    const v = text.trim().replace(/\s+/g, ' ').slice(0, 30);
    if (!v) return;
    const name = v[0].toUpperCase() + v.slice(1);
    setAvoid((cur) => (cur.some((c) => c.toLowerCase() === name.toLowerCase()) ? cur : [...cur, name]));
    setText('');
  };
  return (
    <div className="mt-2.5">
      {custom.length > 0 && (
        <div className="mb-2 flex flex-wrap gap-2">
          {custom.map((c) => (
            <button type="button" key={c} onClick={() => setAvoid((cur) => cur.filter((x) => x !== c))} className="chip !h-9 !bg-danger/15 !text-danger" aria-label={`Remove ${c}`}>{c} <X size={14} /></button>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <input className="field flex-1" placeholder="Something else? e.g. Mango, Okra" aria-label="Add your own allergy or food to avoid" value={text} maxLength={30} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} />
        <button type="button" onClick={add} disabled={!text.trim()} className="btn-ghost !px-4">Add</button>
      </div>
    </div>
  );
}

const MAIN = ['Peanuts', 'Tree nuts', 'Dairy', 'Eggs', 'Fish', 'Shellfish', 'Wheat', 'Gluten', 'Soy', 'Sesame', 'Pork', 'Beef', 'Alcohol'];
const SHELL_PARTS: [string, string][] = [['Crustaceans', 'shrimp, prawns, crab, lobster, crayfish'], ['Molluscs', 'oysters, mussels, clams, scallops, squid, octopus']];

/**
 * Allergy and avoid-list chips. Fish and shellfish are separate; shellfish can be all of it or
 * only crustaceans or only molluscs.
 */
export function AvoidChips({ avoid, setAvoid, big }: { avoid: string[]; setAvoid: (f: (cur: string[]) => string[]) => void; big?: boolean }) {
  const toggle = (c: string) => setAvoid((cur) => {
    if (cur.includes(c)) return cur.filter((x) => x !== c);
    // "All shellfish" replaces the two kinds, and picking one kind replaces "all".
    if (c === 'Shellfish') return [...cur.filter((x) => x !== 'Crustaceans' && x !== 'Molluscs'), c];
    if (c === 'Crustaceans' || c === 'Molluscs') return [...cur.filter((x) => x !== 'Shellfish'), c];
    return [...cur, c];
  });
  const on = (c: string) => avoid.includes(c);
  const chip = (c: string, label = c) => (
    <button type="button" key={c} onClick={() => toggle(c)} aria-pressed={on(c)} className={cx('chip', big ? '!h-11' : '!h-9', on(c) && '!bg-danger/15 !text-danger')} data-testid={`avoid-${c}`}>
      {big && on(c) && <Check size={15} strokeWidth={3} />}{label}
    </button>
  );
  return (
    <div>
      <div className="flex flex-wrap gap-2">{MAIN.map((c) => chip(c, c === 'Shellfish' ? 'Shellfish (all)' : c))}</div>
      <div className="mt-3 rounded-2xl bg-raised p-3">
        <p className="text-[13px] font-semibold text-silver">Only some shellfish?</p>
        <div className="mt-2 grid gap-2">
          {SHELL_PARTS.map(([c, what]) => (
            <button type="button" key={c} onClick={() => toggle(c)} aria-pressed={on(c) || on('Shellfish')} className={cx('flex items-center gap-2 rounded-xl px-3 py-2 text-left text-[14px]', on(c) || on('Shellfish') ? 'bg-danger/15 text-danger' : 'bg-surface')} data-testid={`avoid-${c}`}>
              <span className="font-semibold">{c}</span><span className="min-w-0 truncate text-[13px] opacity-80">{what}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * "Allergy guard" line: what is being kept out of suggestions, search and plans, and the honest
 * limit (names and ingredients, not cross-contact).
 */
export function AllergyGuard({ className }: { className?: string }) {
  const avoid = useAvoid();
  if (!avoid.length) return null;
  return (
    <Link to="/profile?edit=1" className={cx('flex items-start gap-2.5 rounded-2xl bg-raised px-3.5 py-2.5 text-[13px]', className)} data-testid="allergy-guard">
      <ShieldCheck size={16} className="mt-0.5 shrink-0 text-accent" />
      <span className="min-w-0"><b className="text-ink">Allergy guard on:</b> <span className="text-silver">{avoid.join(', ')}. Hidden from suggestions and plans, flagged everywhere else. Checks names and ingredients, not cross-contact: always read labels.</span></span>
    </Link>
  );
}
