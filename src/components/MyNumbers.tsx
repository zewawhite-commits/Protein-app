import { CalendarCheck, Flame, Scale, Target } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { dailyGoal, fromKg } from '@/lib/nutrition';
import { dailyTargets } from '@/lib/energy';
import { useLogStreak } from './ProgressTop';
import { fmt } from './ui';

/** My streak, weight and goal weight, and my daily targets. Only ever shown to me, in Settings. */
export function MyNumbers({ onEdit }: { onEdit: () => void }) {
  const profile = useStore((s) => s.profile)!, unit = useStore((s) => s.settings.bodyUnit);
  const weights = useStore((s) => s.weights), entries = useStore((s) => s.entries);
  const { streak } = useLogStreak();
  const goal = dailyGoal(profile), targets = dailyTargets(profile, goal);
  const current = weights.length ? weights[weights.length - 1].kg : profile.bodyWeightKg;
  return (
    <>
      <div className="num mt-3 grid grid-cols-4 gap-2">
        <Stat icon={<Flame size={15} />} value={fmt(streak)} label="Streak" />
        <Stat icon={<Scale size={15} />} value={current ? fmt(fromKg(current, unit), 1) : '—'} label={unit} />
        <Stat icon={<Target size={15} />} value={profile.goalWeightKg ? fmt(fromKg(profile.goalWeightKg, unit), 1) : '—'} label="Goal" />
        <Stat icon={<CalendarCheck size={15} />} value={fmt(new Set(entries.map((e) => e.date)).size)} label="Logged" />
      </div>
      <section className="mt-4">
        <p className="mb-2 px-1 text-sm font-semibold text-silver">Daily targets</p>
        <button onClick={onEdit} className="card grid w-full grid-cols-4 gap-2 p-4 text-center transition active:scale-[.99]">
          {([['Calories', targets?.kcal, ''], ['Protein', goal, 'g'], ['Carbs', targets?.carbs, 'g'], ['Fat', targets?.fat, 'g']] as const).map(([l, v, u]) => (
            <div key={l}>
              <p className="num text-[17px] font-extrabold">{v == null ? '—' : `${fmt(v)}${u}`}</p>
              <p className="text-xs font-semibold text-silver">{l}</p>
            </div>
          ))}
        </button>
      </section>
    </>
  );
}

function Stat({ icon, value, label }: { icon: React.ReactNode; value: string; label: string }) {
  return (
    <div className="rounded-2xl bg-raised px-1 py-2.5">
      <span className="flex justify-center text-silver">{icon}</span>
      <p className="mt-1 text-[17px] font-extrabold leading-none">{value}</p>
      <p className="mt-1 text-xs font-semibold text-silver">{label}</p>
    </div>
  );
}
