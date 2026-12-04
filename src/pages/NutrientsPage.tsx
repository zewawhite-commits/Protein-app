import { useNavigate } from 'react-router-dom';
import { ArrowDown, ArrowLeft, ArrowUp, Check, X } from 'lucide-react';
import { useStore } from '@/store/useStore';
import { EXTRA_KEYS, NUTRIENTS } from '@/lib/nutrients';
import type { HomeNutrient } from '@/lib/types';
import { cx } from '@/components/ui';
import { usePriorityNutrients } from '@/components/Nutrients';
import { haptic, toast } from '@/components/fx';

const BASE: Record<'protein' | 'carbs' | 'netCarbs' | 'fat' | 'fiber' | 'water', string> = { protein: 'Protein', carbs: 'Carbs', netCarbs: 'Net carbs', fat: 'Fat', fiber: 'Fibre', water: 'Water' };
export const nutrientLabel = (k: HomeNutrient) => (k in BASE ? BASE[k as keyof typeof BASE] : NUTRIENTS[k as keyof typeof NUTRIENTS].label);

/** Ready-made sets; people can change any of them afterwards. */
export const NUTRIENT_PROFILES: { id: string; title: string; note: string; keys: HomeNutrient[] }[] = [
  { id: 'general', title: 'General health', note: 'The basics most people follow', keys: ['protein', 'carbs', 'fat', 'fiber', 'sugar', 'sodium'] },
  { id: 'fitness', title: 'Fitness & performance', note: 'Fuel, recovery and electrolytes', keys: ['protein', 'carbs', 'fat', 'potassium', 'magnesium', 'sodium', 'iron'] },
  { id: 'digestive', title: 'Digestive wellness', note: 'Fibre and sugars', keys: ['fiber', 'sugar', 'addedSugar', 'starch', 'magnesium', 'protein'] },
  { id: 'micro', title: 'Micronutrient focus', note: 'Vitamins and minerals often low', keys: ['iron', 'calcium', 'vitD', 'vitB12', 'folate', 'zinc', 'iodine', 'magnesium'] },
  { id: 'iron', title: 'Iron support', note: 'Iron and what helps you use it', keys: ['iron', 'vitC', 'folate', 'vitB12', 'protein'] },
  { id: 'lowcarb', title: 'Low carb', note: 'Net carbs, fibre and sugars', keys: ['netCarbs', 'fiber', 'sugar', 'protein', 'fat'] },
  { id: 'heart', title: 'Heart-conscious', note: 'Fats, salt and fibre', keys: ['satFat', 'transFat', 'cholesterol', 'sodium', 'omega3', 'potassium', 'fiber'] },
];

const GROUPS: { title: string; keys: HomeNutrient[] }[] = [
  { title: 'Macros', keys: ['protein', 'carbs', 'netCarbs', 'fat', 'fiber'] },
  { title: 'Carbs & sugars', keys: EXTRA_KEYS.filter((k) => NUTRIENTS[k].group === 'carbs') },
  { title: 'Fats', keys: EXTRA_KEYS.filter((k) => NUTRIENTS[k].group === 'fat') },
  { title: 'Vitamins', keys: EXTRA_KEYS.filter((k) => NUTRIENTS[k].group === 'vitamins') },
  { title: 'Minerals', keys: EXTRA_KEYS.filter((k) => NUTRIENTS[k].group === 'minerals') },
];

export default function NutrientsPage() {
  const nav = useNavigate();
  const list = usePriorityNutrients();
  const updateSettings = useStore((s) => s.updateSettings);
  const save = (next: HomeNutrient[]) => {
    const extras = next.filter((k) => k !== 'protein' && k !== 'carbs' && k !== 'fat').slice(0, 2);
    // Home always shows protein, carbs and fat, plus your top two other priorities.
    updateSettings({ priorityNutrients: next, homeNutrients: ['protein', 'carbs', 'fat', ...extras] });
  };
  const toggle = (k: HomeNutrient) => { haptic(); save(list.includes(k) ? list.filter((x) => x !== k) : [...list, k]); };
  const move = (i: number, d: -1 | 1) => { const j = i + d; if (j < 0 || j >= list.length) return; haptic(); const next = [...list]; [next[i], next[j]] = [next[j], next[i]]; save(next); };

  return (
    <div className="animate-fade-up pb-nav">
      <header className="pt-safe flex items-center gap-3 pb-2">
        <button onClick={() => (window.history.length > 1 ? nav(-1) : nav('/profile'))} className="-ml-2 grid h-11 w-11 place-items-center rounded-full" aria-label="Back"><ArrowLeft size={22} /></button>
        <h1 className="text-[28px] font-extrabold tracking-tight">Nutrients I track</h1>
      </header>
      <p className="text-[15px] text-silver">Pick what matters to you and put it in order. Protein, carbs and fat are always on Home, with your top two others next to them. Your nutrients also show first on every food and are marked in the Diary’s “All nutrients”.</p>

      <h2 className="mb-2 mt-6 px-1 text-[13px] font-semibold uppercase tracking-wider text-silver">Start from a profile</h2>
      <div className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 no-scrollbar" data-testid="nutrient-profiles">
        {NUTRIENT_PROFILES.map((p) => (
          <button key={p.id} onClick={() => { haptic(); save(p.keys); toast(`${p.title}: ${p.keys.length} nutrients`); }} className="w-44 shrink-0 rounded-[20px] bg-surface p-3.5 text-left" style={{ boxShadow: 'var(--shadow)' }}>
            <span className="block text-[15px] font-semibold">{p.title}</span>
            <span className="mt-0.5 block text-[13px] text-silver">{p.note}</span>
          </button>
        ))}
      </div>

      <h2 className="mb-2 mt-6 px-1 text-[13px] font-semibold uppercase tracking-wider text-silver">Your priorities · {list.length}</h2>
      {list.length === 0 ? (
        <p className="rounded-[22px] bg-surface p-4 text-sm text-silver">Nothing chosen yet. Pick a profile above or tap nutrients below.</p>
      ) : (
        <ol className="divide-y divide-line overflow-hidden rounded-[22px] bg-surface" style={{ boxShadow: 'var(--shadow)' }} data-testid="priority-list">
          {list.map((k, i) => (
            <li key={k} className="flex items-center gap-2 px-4 py-2.5">
              <span className="num w-6 text-sm font-bold text-accent">{i + 1}</span>
              <span className="min-w-0 flex-1 text-[15px] font-semibold">{nutrientLabel(k)}{(['protein', 'carbs', 'fat'].includes(k) || list.filter((x) => !['protein', 'carbs', 'fat'].includes(x)).indexOf(k) < 2) && <span className="ml-2 text-xs font-medium text-dim">on Home</span>}</span>
              <button onClick={() => move(i, -1)} disabled={i === 0} className="grid h-9 w-9 place-items-center rounded-full bg-raised disabled:opacity-30" aria-label={`Move ${nutrientLabel(k)} up`}><ArrowUp size={16} /></button>
              <button onClick={() => move(i, 1)} disabled={i === list.length - 1} className="grid h-9 w-9 place-items-center rounded-full bg-raised disabled:opacity-30" aria-label={`Move ${nutrientLabel(k)} down`}><ArrowDown size={16} /></button>
              <button onClick={() => toggle(k)} className="grid h-9 w-9 place-items-center rounded-full text-dim" aria-label={`Remove ${nutrientLabel(k)}`}><X size={16} /></button>
            </li>
          ))}
        </ol>
      )}

      {GROUPS.map((g) => (
        <section key={g.title} className="mt-6">
          <h2 className="mb-2 px-1 text-[13px] font-semibold uppercase tracking-wider text-silver">{g.title}</h2>
          <div className="flex flex-wrap gap-2">
            {g.keys.map((k) => {
              const on = list.includes(k);
              const info = k in BASE ? null : NUTRIENTS[k as keyof typeof NUTRIENTS];
              return (
                <button key={k} aria-pressed={on} onClick={() => toggle(k)} className={cx('chip !h-10', on && 'chip-on')} data-testid={`nutrient-${k}`}>
                  {on && <Check size={14} strokeWidth={3} />}{nutrientLabel(k)}{info && <span className="text-xs font-medium text-dim">{info.unit}</span>}
                </button>
              );
            })}
          </div>
        </section>
      ))}
      <p className="mt-6 px-1 text-[13px] leading-relaxed text-silver">Values come from official food tables. When a food’s table doesn’t list a nutrient, it shows as unknown, never as 0. Daily values are general adult references, not medical advice.</p>
    </div>
  );
}
