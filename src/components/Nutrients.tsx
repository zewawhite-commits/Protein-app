import { EXTRA_KEYS, NUTRIENTS, type ExtraKey } from '@/lib/nutrients';
import { cx, fmt } from './ui';
import { useStore } from '@/store/useStore';
import type { HomeNutrient } from '@/lib/types';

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

const fmtAmount = (v: number, unit: string) => `${v < 10 && v > 0 ? fmt(v, 1) : fmt(v)} ${unit}`;

/**
 * Sugars, fats, minerals and vitamins with % of the FDA daily value.
 * `values` are absolute amounts (already scaled to the portion or the day).
 */
export function NutrientList({ values, incomplete, keys = EXTRA_KEYS as readonly ExtraKey[], compact }: {
  values: Partial<Record<ExtraKey, number | null>>;
  incomplete?: Partial<Record<ExtraKey, boolean>>;
  keys?: readonly ExtraKey[];
  compact?: boolean;
}) {
  return (
    <ul className={cx('divide-y divide-line', compact && 'text-[14px]')}>
      {keys.map((k) => {
        const info = NUTRIENTS[k];
        const v = values[k];
        const pct = v != null && info.dv ? v / info.dv : null;
        const over = info.limit && pct != null && pct > 1;
        return (
          <li key={k} className="py-2">
            <div className="flex items-baseline justify-between gap-3">
              <span className="font-medium">{info.label}{info.limit && <span className="ml-1 text-[12px] text-dim">limit</span>}</span>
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

export const DV_NOTE = '% of the daily value (US FDA reference for adults). * Some foods have no value in the source data, so the real total may be higher.';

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
          <p className="pt-2 text-[12px] font-bold uppercase tracking-wider text-accent">Your nutrients</p>
          <NutrientList values={values} incomplete={incomplete} keys={mine} compact={compact} />
        </section>
      )}
      {(['carbs', 'fat', 'minerals', 'vitamins'] as const).map((g) => {
        const keys = rest.filter((k) => NUTRIENTS[k].group === g);
        if (!keys.length) return null;
        return (
          <section key={g} className="mt-3">
            <p className="text-[12px] font-bold uppercase tracking-wider text-silver">{GROUP_TITLE[g]}</p>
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

/** The person's own nutrient priorities (Profile → Nutrients I track), most important first. */
export function usePriorityNutrients(): HomeNutrient[] {
  const pri = useStore((s) => s.settings.priorityNutrients);
  const home = useStore((s) => s.settings.homeNutrients);
  return pri?.length ? pri : home?.length ? home : ['protein', 'carbs', 'fat', 'fiber'];
}
