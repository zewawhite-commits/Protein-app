import { ALL_KEYS, isDetail, NO_FIGURES, NOT_MEASURED, NUTRIENTS, type ExtraKey } from '@/lib/nutrients';
import { reference } from '@/lib/references';
import { cx, fmt } from './ui';
import { useStore } from '@/store/useStore';
import type { HomeNutrient } from '@/lib/types';
import type { ReactNode } from 'react';

export const MACRO_COLOR = { protein: 'bg-accent', carbs: 'bg-[rgb(var(--carbs))]', fat: 'bg-[rgb(var(--fat))]', fiber: 'bg-silver' } as const;

/** One macro with an optional target: "82 / 140 g" and a progress bar. */
export function MacroBar({ label, value, target, color, incomplete }: { label: string; value: number; target?: number; color: keyof typeof MACRO_COLOR; incomplete?: boolean }) {
  const pct = target ? value / target : 0;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[14px] font-semibold">
          <span className={cx('h-2 w-2 rounded-full', MACRO_COLOR[color])} /> {label}
        </span>
        <span className="num text-[14px]">
          <b>{fmt(value)}{incomplete && <span title="Some foods have no value for this in the source data">*</span>}</b>
          <span className="text-silver">{target ? ` / ${fmt(target)} g` : ' g'}</span>
        </span>
      </div>
      <div className="depth-track mt-1.5 h-2.5 overflow-hidden rounded-full bg-raised">
        <div className={cx('depth-row h-full rounded-full transition-all duration-700', MACRO_COLOR[color])} style={{ width: `${Math.min(100, (target ? pct : 0) * 100)}%` }} />
      </div>
    </div>
  );
}

export const fmtAmount = (v: number, unit: string) => `${v < 10 && v > 0 ? fmt(v, 1) : fmt(v)} ${unit}`;

/** The person's own daily amount for each nutrient (by age, sex and pregnancy), or the general one. */
export function useReference() {
  const profile = useStore((x) => x.profile);
  return (k: ExtraKey) => reference(k, profile);
}

type Counts = { known?: Partial<Record<string, number>>; foods?: number };

/**
 * Sugars, fats, vitamins, minerals, amino acids and more, against the person's daily amount where an official one exists.
 * `values` are absolute amounts (already scaled to the portion or the day).
 */
export function NutrientList({ values, incomplete, keys = ALL_KEYS, compact, highlight, known, foods }: {
  values: Partial<Record<ExtraKey, number | null>>;
  incomplete?: Partial<Record<ExtraKey, boolean>>;
  keys?: readonly ExtraKey[];
  /** For one food or plate: the amount and its share of the day, without what's left. */
  compact?: boolean;
  /** The person's own nutrients: marked "Yours" so they're easy to find. */
  highlight?: readonly string[];
} & Counts) {
  const ref = useReference();
  return (
    <ul className={cx('divide-y divide-line', compact && 'text-[14px]')}>
      {keys.map((k) => {
        const info = NUTRIENTS[k];
        const v = values[k];
        const r = ref(k);
        const pct = v != null && r.amount ? v / r.amount : null;
        const limit = r.kind === 'limit';
        const over = limit && pct != null && pct > 1;
        const tooMuch = v != null && r.upper != null && !r.upperFrom && v > r.upper;
        const left = r.amount != null && v != null ? r.amount - v : null;
        const seen = known?.[k];
        const about = compact || v == null ? '' : [
          left == null ? '' : left > 0 ? `${fmtAmount(left, info.unit)} ${limit ? 'under the limit' : 'left'}` : limit ? `${fmtAmount(-left, info.unit)} over the limit` : 'Reached',
          foods && seen != null && seen < foods ? `known for ${seen} of ${foods} foods` : '',
        ].filter(Boolean).join(' · ');
        return (
          <li key={k} className={cx('py-2', highlight?.includes(k) && '-mx-2 rounded-xl bg-accent/5 px-2')} data-mine={highlight?.includes(k) ? '1' : undefined} data-nutrient={k}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="min-w-0 font-medium">{info.label}{compact && limit && <span className="ml-1 text-[13px] text-dim">limit</span>}{highlight?.includes(k) && ' '}{highlight?.includes(k) && <span className="ml-1 rounded-full bg-accent/15 px-1.5 py-0.5 text-[12px] font-bold text-accent">Yours</span>}</span>
              <span className="num shrink-0 whitespace-nowrap">
                {v == null ? <span className="text-dim">no data</span> : <b>{fmtAmount(v, info.unit)}{incomplete?.[k] && '*'}</b>}
                {!compact && r.amount != null && <span className="text-silver"> / {fmtAmount(r.amount, info.unit)}</span>}
                {compact && pct != null && <span className={cx('ml-2 inline-block w-11 text-right text-xs', over ? 'font-semibold text-warn' : 'text-silver')}>{fmt(pct * 100)}%</span>}
              </span>
            </div>
            {pct != null && (
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-raised">
                <div className={cx('h-full rounded-full', over || tooMuch ? 'bg-warn' : limit ? 'bg-silver' : 'bg-accent')} style={{ width: `${Math.min(100, pct * 100)}%` }} />
              </div>
            )}
            {about && <p className="mt-1 text-[13px] text-silver">{about}</p>}
            {!compact && tooMuch && <p className="mt-1 text-[13px] font-semibold text-warn">Above the upper limit of {fmtAmount(r.upper!, info.unit)} a day.</p>}
            {k === 'sodium' && v != null && <p className="text-[13px] text-dim" data-testid="as-salt">The same as {Math.round(v / 40) / 10} g of salt.</p>}
            {!compact && info.note && <p className="text-[13px] text-dim">{info.note}</p>}
          </li>
        );
      })}
    </ul>
  );
}

export const DV_NOTE = '* Some foods have no figure for this, so the real total may be higher.';
/** Where the daily amounts come from, in plain words. */
export function RefNote() {
  const p = useStore((x) => x.profile);
  const known = !!p?.age && (p.sex === 'male' || p.sex === 'female');
  return (
    <div className="space-y-1 px-1 text-[13px] text-dim" data-testid="ref-note">
      <p>{DV_NOTE}</p>
      <p>{p?.pregnant ? 'Daily amounts are the US National Academies’ figures for pregnancy. Some are higher while breastfeeding.' : known ? 'Daily amounts are the US National Academies’ figures for your age and sex.' : 'Daily amounts are general US figures for adults. Add your age and sex for your own.'} Nutrients without an official amount show no target. General information, not medical advice.</p>
    </div>
  );
}

const GROUP_ORDER = ['carbs', 'fat', 'vitamins', 'minerals', 'amino', 'other'] as const;
export const GROUP_TITLE = { carbs: 'Carbs, fibre & sugars', fat: 'Fats & fatty acids', vitamins: 'Vitamins', minerals: 'Minerals', amino: 'Amino acids', other: 'Other compounds' } as const;
export const keysIn = (g: (typeof GROUP_ORDER)[number]) => ALL_KEYS.filter((k) => NUTRIENTS[k].group === g && !NO_FIGURES.has(k));

/**
 * The full breakdown of one food or plate, the person's priority nutrients first (highlighted), then everything else by group.
 * `priority` may include macros (protein, carbs…); only the vitamin/mineral/sugar/fat keys are listed here.
 * A detailed nutrient the food has no figure for is left out, so the list isn't rows of "no data".
 */
export function GroupedNutrientList({ values, incomplete, priority = [], compact }: {
  values: Partial<Record<ExtraKey, number | null>>;
  incomplete?: Partial<Record<ExtraKey, boolean>>;
  priority?: readonly string[];
  compact?: boolean;
}) {
  const mine = priority.filter((k): k is ExtraKey => (ALL_KEYS as readonly string[]).includes(k));
  const rest = ALL_KEYS.filter((k) => !mine.includes(k) && (!isDetail(k) || values[k] != null));
  return (
    <div>
      {mine.length > 0 && (
        <section className="rounded-2xl bg-accent/5 px-3 py-1" data-testid="priority-nutrients">
          <p className="pt-2 text-[13px] font-bold uppercase tracking-wider text-accent">Your nutrients</p>
          <NutrientList values={values} incomplete={incomplete} keys={mine} compact={compact} />
        </section>
      )}
      {GROUP_ORDER.map((g) => {
        const keys = rest.filter((k) => NUTRIENTS[k].group === g);
        if (!keys.length) return null;
        return (
          <section key={g} className="mt-3" data-testid={`group-${g}`}>
            <p className="text-[13px] font-bold uppercase tracking-wider text-silver">{GROUP_TITLE[g]}</p>
            <NutrientList values={values} incomplete={incomplete} keys={keys} compact={compact} />
          </section>
        );
      })}
    </div>
  );
}

/** A one-line glance at the priority nutrients for a portion: "Iron 2.1 mg · Vitamin C 14 mg". */
export function PriorityGlance({ values, priority }: { values: Partial<Record<ExtraKey, number | null>>; priority: readonly string[] }) {
  const mine = priority.filter((k): k is ExtraKey => (ALL_KEYS as readonly string[]).includes(k)).slice(0, 4);
  if (!mine.length) return null;
  return (
    <p className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[13px]" data-testid="priority-glance">
      {mine.map((k) => {
        const v = values[k];
        return <span key={k}><span className="text-silver">{NUTRIENTS[k].label}</span> <b className="num">{v == null ? 'unknown' : fmtAmount(v, NUTRIENTS[k].unit)}</b></span>;
      })}
    </p>
  );
}

/** The four nutrients on Home until the person picks their own. */
export const DEFAULT_HOME: HomeNutrient[] = ['protein', 'carbs', 'iron', 'fiber'];

/** The person's own nutrient priorities (Settings → Nutrients I track), most important first. */
export function usePriorityNutrients(): HomeNutrient[] {
  const pri = useStore((s) => s.settings.priorityNutrients);
  const home = useStore((s) => s.settings.homeNutrients);
  return pri?.length ? pri : home?.length ? home : DEFAULT_HOME;
}

/**
 * The Diary's full-day breakdown: every nutrient we have, grouped into expandable categories.
 * Missing data reads "no data" (never 0); a * means some foods have no value for it.
 */
export function NutrientBreakdown({ values, incomplete, macros, water, highlight, known, foods, find = '' }: {
  values: Partial<Record<ExtraKey, number | null>>;
  incomplete?: Partial<Record<ExtraKey, boolean>>;
  macros: { key: string; label: string; value: number; target?: number; unit: string; incomplete?: boolean }[];
  water?: { ml: number; goal: number };
  highlight: readonly string[];
  /** Only nutrients whose name matches (all groups open). */
  find?: string;
} & Counts) {
  const needle = find.trim().toLowerCase();
  const match = (label: string, k: string) => !needle || label.toLowerCase().includes(needle) || k.toLowerCase().includes(needle);
  const groups = GROUP_ORDER.map((id) => ({ id, title: GROUP_TITLE[id], keys: keysIn(id).filter((k) => match(NUTRIENTS[k].label, k)) }));
  const shownMacros = macros.filter((m) => match(m.label, m.key));
  const showWater = !!water && match('Water', 'water');
  const mineIn = (keys: readonly string[]) => keys.filter((k) => highlight.includes(k)).length;
  const Row = ({ label, value, target, unit, star, mine }: { label: string; value: number; target?: number; unit: string; star?: boolean; mine?: boolean }) => (
    <li className={cx('flex items-baseline justify-between gap-3 py-2', mine && '-mx-2 rounded-xl bg-accent/5 px-2')} data-mine={mine ? '1' : undefined}>
      <span className="min-w-0 font-medium">{label}{mine && ' '}{mine && <span className="ml-1 rounded-full bg-accent/15 px-1.5 py-0.5 text-[12px] font-bold text-accent">Yours</span>}</span>
      <span className="num shrink-0 whitespace-nowrap"><b>{fmt(value, value < 10 && value % 1 ? 1 : 0)}{star && '*'}</b><span className="text-silver">{target ? ` / ${fmt(target)} ${unit}` : ` ${unit}`}</span></span>
    </li>
  );
  const Group = ({ id, title, count, mine, children, open }: { id: string; title: string; count: number; mine: number; children: ReactNode; open?: boolean }) => (
    <details className="group rounded-2xl bg-raised/60 px-3" open={open} data-testid={`breakdown-${id}`}>
      <summary className="flex cursor-pointer list-none items-center justify-between py-3">
        <span className="text-[15px] font-semibold">{title} <span className="text-[13px] font-medium text-silver">· {count}</span>{mine > 0 && <span className="ml-1.5 text-[13px] font-bold text-accent">{mine} yours</span>}</span>
        <span className="text-silver transition group-open:rotate-180">⌄</span>
      </summary>
      <div className="pb-2">{children}</div>
    </details>
  );
  return (
    <div className="space-y-2" data-testid="nutrient-breakdown">
      {(shownMacros.length > 0 || showWater) && (
        <Group id="macros" title="Macronutrients" count={shownMacros.length + (showWater ? 1 : 0)} mine={mineIn([...shownMacros.map((m) => m.key), ...(showWater ? ['water'] : [])])} open>
          <ul className="divide-y divide-line">
            {shownMacros.map((m) => <Row key={m.key} label={m.label} value={m.value} target={m.target} unit={m.unit} star={m.incomplete} mine={highlight.includes(m.key)} />)}
            {showWater && <Row label="Water" value={water!.ml} target={water!.goal} unit="ml" mine={highlight.includes('water')} />}
          </ul>
        </Group>
      )}
      {groups.map((g) => g.keys.length > 0 && (
        <Group key={g.id + (needle ? '-found' : '')} id={g.id} title={g.title} count={g.keys.length} mine={mineIn(g.keys)} open={!!needle || mineIn(g.keys) > 0}>
          <NutrientList values={values} incomplete={incomplete} keys={g.keys} highlight={highlight} known={known} foods={foods} />
        </Group>
      ))}
      {needle && !shownMacros.length && !showWater && groups.every((g) => !g.keys.length) && <p className="px-1 py-3 text-[14px] text-silver">{NOT_MEASURED.some((n) => n.toLowerCase().includes(needle)) ? 'Official food tables don’t measure this one, so we don’t show a guess.' : 'No nutrient by that name.'}</p>}
      <RefNote />
      {!needle && <p className="px-1 text-[13px] text-dim">Not measured by official food tables, so not shown: {NOT_MEASURED.join(', ').toLowerCase()}.</p>}
    </div>
  );
}
