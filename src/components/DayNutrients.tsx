import { energyNum, energyUnit } from '@/lib/show';
import { useMemo } from 'react';
import { useDay, useDayTargets } from '@/lib/hooks';
import { knownTotals } from '@/lib/nutrition';
import { useDetails } from '@/lib/nutrientDetails';
import { waterGoal } from './Water';
import { useStore } from '@/store/useStore';
import { DayKnown } from './Known';
import { NutrientBreakdown, usePriorityNutrients } from './Nutrients';

/** Every nutrient for one day: eaten, the daily amount and what's left. Used by the Diary and All Nutrients. */
export function DayNutrients({ date, find }: { date: string; find?: string }) {
  useDetails();
  const { entries, totals, goal } = useDay(date);
  const targets = useDayTargets(date, goal);
  const mine = usePriorityNutrients();
  const ml = useStore((s) => s.water?.[date] ?? 0);
  const kg = useStore((s) => s.profile?.bodyWeightKg), ownGoal = useStore((s) => s.settings.waterGoalMl);
  const values = useMemo(() => knownTotals(totals, entries), [totals, entries]);
  const inc = totals.incomplete;
  if (!totals.foods) return <p className="mt-2 px-1 text-[14px] text-silver">Log food for this day to see every vitamin, mineral and more.</p>;
  return (<>
    {!find && <DayKnown entries={entries} />}
    <NutrientBreakdown find={find} values={values} incomplete={inc} known={totals.known} foods={totals.foods} highlight={mine}
      water={{ ml, goal: waterGoal(kg, ownGoal) }}
      macros={[
        { key: 'kcal', label: 'Calories', value: energyNum(totals.kcal), target: targets ? energyNum(targets.kcal) : undefined, unit: energyUnit(), incomplete: inc.kcal },
        { key: 'protein', label: 'Protein', value: totals.protein, target: goal || undefined, unit: 'g' },
        { key: 'carbs', label: 'Carbohydrates', value: totals.carbs, target: targets?.carbs, unit: 'g', incomplete: inc.carbs },
        { key: 'netCarbs', label: 'Net carbs', value: Math.max(0, totals.carbs - totals.fiber), unit: 'g', incomplete: inc.carbs || inc.fiber },
        { key: 'fat', label: 'Total fat', value: totals.fat, target: targets?.fat, unit: 'g', incomplete: inc.fat },
        { key: 'fiber', label: 'Fibre', value: totals.fiber, target: targets?.fiber, unit: 'g', incomplete: inc.fiber },
      ]} />
  </>
  );
}
