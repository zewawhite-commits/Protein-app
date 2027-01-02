import { PickField, type PickOption } from '@/components/PickField';
import { useMemo } from 'react';
import { ShieldCheck, TriangleAlert } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '@/store/useStore';
import { allergensIn, allergensInAll, avoidSet, foodAllergens, foodTraces } from '@/lib/allergens';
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
export function AllergyBanner({ food, className, product }: { food: Named; className?: string; /** A packaged product: say so when its ingredients aren't known. */ product?: boolean }) {
  const hits = useAllergens(food);
  const avoid = useAvoid();
  const traces = useMemo(() => foodTraces(food, avoid), [food, avoid]);
  if (!hits.length && traces.length) return (
    <div role="alert" className={cx('flex items-start gap-3 rounded-3xl bg-warn/15 px-4 py-3', className)} data-testid="allergy-traces">
      <TriangleAlert size={18} className="mt-0.5 shrink-0 text-warn" />
      <p className="text-[14px] font-semibold leading-snug">
        The label says it may contain traces of {traces.join(', ').toLowerCase()} (cross-contact).
        <span className="block font-normal text-silver">Not an ingredient, but not guaranteed free of it. Skip it if even traces affect you.</span>
      </p>
    </div>
  );
  if (!hits.length && product && avoid.length && !food.label?.ingredients && !food.label?.allergens?.length) return (
    <p className={cx('flex items-start gap-3 rounded-3xl bg-raised px-4 py-3 text-[14px] leading-snug', className)} data-testid="allergy-unknown">
      <TriangleAlert size={18} className="mt-0.5 shrink-0 text-warn" />
      <span>We don’t have this product’s ingredients, so we can’t check it for {avoid.join(', ').toLowerCase()}. Read the pack first.</span>
    </p>
  );
  if (!hits.length) return null;
  return (
    <div role="alert" className={cx('flex items-start gap-3 rounded-3xl bg-danger/10 px-4 py-3 text-danger', className)}>
      <TriangleAlert size={18} className="mt-0.5 shrink-0" />
      <p className="text-[14px] font-semibold leading-snug">
        May contain {hits.join(', ').toLowerCase()} — on your avoid list.
        <span className="block font-normal opacity-90">Based on the name, recipe or pack. Always check the label or ask how it was made.</span>
      </p>
    </div>
  );
}

/** Small tag for lists (search results, scan matches). */
export function AllergyTag({ food }: { food: Named }) {
  const hits = useAllergens(food);
  if (!hits.length) return null;
  return (
    <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-danger/10 px-2 py-0.5 text-[13px] font-semibold text-danger" title={`May contain ${hits.join(', ')}`}>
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
    <div role="alert" className={cx('flex items-start gap-3 rounded-3xl bg-danger/10 px-4 py-3 text-danger', className)}>
      <TriangleAlert size={18} className="mt-0.5 shrink-0" />
      <p className="text-[14px] font-semibold leading-snug">
        This {what} may contain {hits.join(', ').toLowerCase()}, which is on your avoid list.
        <span className="block font-normal opacity-90">Swap those ingredients or ask for a new one.</span>
      </p>
    </div>
  );
}

/** Under a Coach answer that names something on the avoid list, whether Coach suggests it or warns about it. */
export function AllergyMention({ text }: { text: string }) {
  const avoid = useAvoid();
  const hits = useMemo(() => allergensIn(text, avoid), [text, avoid]);
  if (!hits.length) return null;
  return (
    <p role="alert" data-testid="allergy-mention" className="mt-2 flex items-start gap-2 rounded-2xl bg-danger/10 px-3 py-2 text-[14px] font-semibold leading-snug text-danger">
      <TriangleAlert size={16} className="mt-0.5 shrink-0" /> This mentions {hits.join(', ').toLowerCase()}, which you avoid. Check before you eat it.
    </p>
  );
}

const AVOID_OPTIONS: PickOption[] = ['Peanuts', 'Tree nuts', 'Dairy', 'Eggs', 'Fish', 'Shellfish', 'Wheat', 'Gluten', 'Soy', 'Sesame', 'Pork', 'Beef'].map((value) => (value === 'Shellfish'
  ? { value, parts: [{ value: 'Crustaceans', sub: 'shrimp, prawns, crab, lobster, crayfish' }, { value: 'Molluscs', sub: 'oysters, mussels, clams, scallops, squid, octopus' }] } : { value }));

/**
 * Allergies and foods to avoid: search, tick, or add your own word. Fish and shellfish are separate; shellfish can be
 * all of it, or only crustaceans or only molluscs.
 */
export function AvoidPicker({ avoid, setAvoid }: { avoid: string[]; setAvoid: (f: (cur: string[]) => string[]) => void }) {
  const toggle = (c: string) => setAvoid((cur) => {
    if (cur.includes(c)) return cur.filter((x) => x !== c);
    // "Shellfish" covers both kinds. Unticking one kind while it's on leaves the other.
    if (c === 'Shellfish') return [...cur.filter((x) => x !== 'Crustaceans' && x !== 'Molluscs'), c];
    const other = c === 'Crustaceans' ? 'Molluscs' : c === 'Molluscs' ? 'Crustaceans' : '';
    if (other && cur.includes('Shellfish')) return [...cur.filter((x) => x !== 'Shellfish'), other];
    if (other && cur.includes(other)) return [...cur.filter((x) => x !== other), 'Shellfish'];
    return [...cur, c];
  });
  return <PickField label="Allergies or foods you avoid" placeholder="Search foods or allergens" options={AVOID_OPTIONS} picked={avoid} onToggle={toggle} onAdd={(v) => setAvoid((cur) => [...cur, v])} testId="avoid" />;
}

/**
 * "Allergy guard" line: what is being kept out of suggestions, search and plans, and the honest
 * limit (names and ingredients, not cross-contact).
 */
export function AllergyGuard({ className }: { className?: string }) {
  const avoid = useAvoid();
  if (!avoid.length) return null;
  return (
    <Link to="/settings?s=you&edit=1" className={cx('flex items-start gap-2.5 rounded-2xl bg-raised px-3.5 py-2.5 text-[13px]', className)} data-testid="allergy-guard">
      <ShieldCheck size={16} className="mt-0.5 shrink-0 text-accent" />
      <span className="min-w-0"><b className="text-ink">Allergy guard on:</b> <span className="text-silver">{avoid.join(', ')}. Hidden from suggestions and plans, flagged everywhere else. Checks names and ingredients, not cross-contact: always read labels.</span></span>
    </Link>
  );
}
