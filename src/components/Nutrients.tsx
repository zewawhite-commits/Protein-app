import { EXTRA_KEYS, NUTRIENTS, type ExtraKey } from '@/lib/nutrients';
import { ironTarget } from '@/lib/iron';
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

/**
 * Sugars, fats, minerals and vitamins with % of the FDA daily value.
 * `values` are absolute amounts (already scaled to the portion or the day).
 */
export function NutrientList({ values, incomplete, keys = EXTRA_KEYS as readonly ExtraKey[], compact, highlight }: {
  values: Partial<Record<ExtraKey, number | null>>;
  incomplete?: Partial<Record<ExtraKey, boolean>>;
  keys?: readonly ExtraKey[];
  compact?: boolean;
  /** The person's own nutrients: marked "Yours" so they're easy to find. */
  highlight?: readonly string[];
}) {
  const iron = ironTarget(useStore((x) => x.profile));
  return (
    <ul className={cx('divide-y divide-line', compact && 'text-[14px]')}>
      {keys.map((k) => {
        const info = NUTRIENTS[k];
        const v = values[k];
        // Iron needs differ a lot by age and sex: the person's own amount, as on Home and Goals.
        const dv = k === 'iron' ? iron ?? info.dv : info.dv;
        const pct = v != null && dv ? v / dv : null;
        const over = info.limit && pct != null && pct > 1;
        return (
          <li key={k} className={cx('py-2', highlight?.includes(k) && '-mx-2 rounded-xl bg-accent/5 px-2')} data-mine={highlight?.includes(k) ? '1' : undefined}>
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-medium">{info.label}{info.limit && <span className="ml-1 text-[13px] text-dim">limit</span>}{highlight?.includes(k) && <span className="ml-1.5 rounded-full bg-accent/15 px-1.5 py-0.5 text-[12px] font-bold text-accent">Yours</span>}</span>
              <span className="num">
                {v == null ? <span className="text-dim">no data</span> : <b>{fmtAmount(v, info.unit)}{incomplete?.[k] && '*'}</b>}
                {pct != null && <span className={cx('ml-2 inline-block w-11 text-right text-xs', over ? 'font-semibold text-warn' : 'text-silver')}>{fmt(pct * 100)}%</span>}
              </span>
            </div>
            {pct != null && (
              <div className="mt-1 h-1 overflow-hidden rounded-full bg-raised">
                <div className={cx('h-full rounded-full', over ? 'bg-warn' : info.limit ? 'bg-silver' : 'bg-accent')} style={{ width: `${Math.min(100, pct * 100)}%` }} />
              </div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

export const DV_NOTE = '% of the daily value (US FDA reference for adults; iron uses your age and sex). * Some foods have no value in the source data, so the real total may be higher.';

const GROUP_TITLE = { carbs: 'Carbs & sugars', fat: 'Fats', minerals: 'Minerals', vitamins: 'Vitamins' } as const;

/**
 * The full breakdown, the person's priority nutrients first (highlighted), then everything else by group.
 * `priority` may include macros (protein, carbs…); only the vitamin/mineral/sugar/fat keys are listed here.
 */
export function GroupedNutrientList({ values, incomplete, priority = [], compact }: {
  values: Partial<Record<ExtraKey, number | null>>;
  incomplete?: Partial<Record<ExtraKey, boolean>>;
  priority?: readonly string[];
  compact?: boolean;
}) {
  const mine = priority.filter((k): k is ExtraKey => (EXTRA_KEYS as readonly string[]).includes(k));
  const rest = EXTRA_KEYS.filter((k) => !mine.includes(k));
  return (
    <div>
      {mine.length > 0 && (
        <section className="rounded-2xl bg-accent/5 px-3 py-1" data-testid="priority-nutrients">
          <p className="pt-2 text-[13px] font-bold uppercase tracking-wider text-accent">Your nutrients</p>
          <NutrientList values={values} incomplete={incomplete} keys={mine} compact={compact} />
        </section>
      )}
      {(['carbs', 'fat', 'minerals', 'vitamins'] as const).map((g) => {
        const keys = rest.filter((k) => NUTRIENTS[k].group === g);
        if (!keys.length) return null;
        return (
          <section key={g} className="mt-3">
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
  const mine = priority.filter((k): k is ExtraKey => (EXTRA_KEYS as readonly string[]).includes(k)).slice(0, 4);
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
export function NutrientBreakdown({ values, incomplete, macros, water, highlight }: {
  values: Partial<Record<ExtraKey, number | null>>;
  incomplete?: Partial<Record<ExtraKey, boolean>>;
  macros: { key: string; label: string; value: number; target?: number; unit: string; incomplete?: boolean }[];
  water?: { ml: number; goal: number };
  highlight: readonly string[];
}) {
  const groups: { id: string; title: string; keys: ExtraKey[] }[] = [
    { id: 'carbs', title: 'Carbs & sugars', keys: EXTRA_KEYS.filter((k) => NUTRIENTS[k].group === 'carbs') },
    { id: 'fat', title: 'Fats', keys: EXTRA_KEYS.filter((k) => NUTRIENTS[k].group === 'fat') },
    { id: 'vitamins', title: 'Vitamins', keys: EXTRA_KEYS.filter((k) => NUTRIENTS[k].group === 'vitamins') },
    { id: 'minerals', title: 'Minerals', keys: EXTRA_KEYS.filter((k) => NUTRIENTS[k].group === 'minerals') },
  ];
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
      <Group id="macros" title="Macronutrients" count={macros.length} mine={mineIn(macros.map((m) => m.key))} open>
        <ul className="divide-y divide-line">{macros.map((m) => <Row key={m.key} label={m.label} value={m.value} target={m.target} unit={m.unit} star={m.incomplete} mine={highlight.includes(m.key)} />)}</ul>
      </Group>
      {groups.map((g) => (
        <Group key={g.id} id={g.id} title={g.title} count={g.keys.length} mine={mineIn(g.keys)} open={mineIn(g.keys) > 0}>
          <NutrientList values={values} incomplete={incomplete} keys={g.keys} highlight={highlight} />
        </Group>
      ))}
      {water && (
        <Group id="other" title="Other" count={1} mine={mineIn(['water'])} open={highlight.includes('water')}>
          <ul><Row label="Water" value={water.ml} target={water.goal} unit="ml" mine={highlight.includes('water')} /></ul>
        </Group>
      )}
      <p className="px-1 text-[13px] text-dim">{DV_NOTE} Reference values are general guides, not medical advice for you.</p>
    </div>
  );
}
